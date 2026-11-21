"""Inspeção óptica determinística de imagens via Pillow + numpy (sem OpenCV)."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from typing import Any

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import get_settings

JPEG_MAGIC = b"\xff\xd8\xff"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

MIN_SHORT_SIDE_PX = 600
MIN_LONG_SIDE_PX = 800
ANALYSIS_MAX_SIDE_PX = 1000
MIN_BRIGHTNESS = 45.0
MAX_BRIGHTNESS = 242.0


@dataclass(slots=True)
class ImageAnalysisResult:
    passed: bool
    rejection_code: str
    message_ptbr: str
    sharpness_score: float | None
    brightness_score: float | None
    width: int | None
    height: int | None
    mime_type: str | None
    extension: str | None
    metrics: dict[str, Any]


def detect_image_signature(data: bytes) -> tuple[str | None, str | None]:
    """Detecta assinatura binária JPEG ou PNG exclusivamente por magic bytes."""
    if data.startswith(JPEG_MAGIC):
        return ("image/jpeg", ".jpg")
    if data.startswith(PNG_MAGIC):
        return ("image/png", ".png")
    return (None, None)


def analyze_pil_image(
    img: Image.Image,
    *,
    min_sharpness_score: float | None = None,
    mime_type: str = "image/jpeg",
    extension: str = ".jpg",
) -> ImageAnalysisResult:
    """Executa análise de resolução, luminância BT.601 e variância Laplaciana 2D em PIL Image."""
    settings = get_settings()
    min_short_side_px = settings.IMAGE_MIN_SHORT_SIDE_PX
    min_long_side_px = settings.IMAGE_MIN_LONG_SIDE_PX
    analysis_max_side_px = settings.IMAGE_ANALYSIS_MAX_SIDE_PX
    min_brightness = settings.IMAGE_MIN_BRIGHTNESS
    max_brightness = settings.IMAGE_MAX_BRIGHTNESS
    resolved_min_sharpness = (
        float(min_sharpness_score)
        if min_sharpness_score is not None
        else float(settings.DEFAULT_MIN_SHARPNESS_SCORE)
    )

    try:
        transposed = ImageOps.exif_transpose(img)
    except Exception:
        transposed = img

    rgb_img = transposed.convert("RGB") if transposed.mode != "RGB" else transposed

    width, height = rgb_img.size
    short_side = min(width, height)
    long_side = max(width, height)

    if short_side < min_short_side_px or long_side < min_long_side_px:
        return ImageAnalysisResult(
            passed=False,
            rejection_code="LOW_RESOLUTION",
            message_ptbr=(
                f"Resolução muito baixa ({width}x{height} px). "
                f"Envie uma foto nítida com pelo menos {min_long_side_px}x{min_short_side_px} px."
            ),
            sharpness_score=None,
            brightness_score=None,
            width=width,
            height=height,
            mime_type=mime_type,
            extension=extension,
            metrics={
                "width": width,
                "height": height,
                "min_short_side": min_short_side_px,
                "min_long_side": min_long_side_px,
            },
        )

    if long_side > analysis_max_side_px:
        scale = analysis_max_side_px / float(long_side)
        resized_size = (
            max(3, int(round(width * scale))),
            max(3, int(round(height * scale))),
        )
        analysis_img = rgb_img.resize(resized_size, Image.Resampling.BILINEAR)
    else:
        analysis_img = rgb_img

    rgb = np.asarray(analysis_img, dtype=np.float64)
    luminance = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    brightness_score = float(np.mean(luminance))

    # Convolução discreta Laplaciana 3x3 sobre pixels internos (kernel [[0,1,0],[1,-4,1],[0,1,0]])
    laplacian = (
        luminance[:-2, 1:-1]
        + luminance[2:, 1:-1]
        + luminance[1:-1, :-2]
        + luminance[1:-1, 2:]
        - 4.0 * luminance[1:-1, 1:-1]
    )
    sharpness_score = float(np.var(laplacian))

    metrics: dict[str, Any] = {
        "width": width,
        "height": height,
        "analysis_width": analysis_img.size[0],
        "analysis_height": analysis_img.size[1],
        "brightness_score": round(brightness_score, 2),
        "sharpness_score": round(sharpness_score, 2),
        "min_sharpness_score": resolved_min_sharpness,
    }

    if brightness_score < min_brightness:
        return ImageAnalysisResult(
            passed=False,
            rejection_code="IMAGE_TOO_DARK",
            message_ptbr=(
                f"Imagem muito escura (luminosidade {brightness_score:.0f}/255, mínimo {min_brightness:.0f}) — "
                "acenda a luz do ambiente e fotografe o documento sem sombras."
            ),
            sharpness_score=sharpness_score,
            brightness_score=brightness_score,
            width=width,
            height=height,
            mime_type=mime_type,
            extension=extension,
            metrics=metrics,
        )

    if brightness_score > max_brightness:
        return ImageAnalysisResult(
            passed=False,
            rejection_code="IMAGE_OVEREXPOSED",
            message_ptbr=(
                f"Imagem estourada ou em branco (luminosidade {brightness_score:.0f}/255, máximo {max_brightness:.0f}) — "
                "evite usar flash direto sobre plástico."
            ),
            sharpness_score=sharpness_score,
            brightness_score=brightness_score,
            width=width,
            height=height,
            mime_type=mime_type,
            extension=extension,
            metrics=metrics,
        )

    if sharpness_score < resolved_min_sharpness:
        return ImageAnalysisResult(
            passed=False,
            rejection_code="IMAGE_BLURRY",
            message_ptbr=(
                f"Foto sem foco suficiente (nitidez {sharpness_score:.1f} abaixo do mínimo {resolved_min_sharpness:.0f}) — "
                "apoie o documento sobre uma mesa iluminada e tente novamente."
            ),
            sharpness_score=sharpness_score,
            brightness_score=brightness_score,
            width=width,
            height=height,
            mime_type=mime_type,
            extension=extension,
            metrics=metrics,
        )

    return ImageAnalysisResult(
        passed=True,
        rejection_code="OK",
        message_ptbr=(
            f"Imagem aprovada com nitidez {sharpness_score:.0f} e iluminação adequada ({brightness_score:.0f}/255)."
        ),
        sharpness_score=sharpness_score,
        brightness_score=brightness_score,
        width=width,
        height=height,
        mime_type=mime_type,
        extension=extension,
        metrics=metrics,
    )


def analyze_image_bytes(
    data: bytes,
    min_sharpness_score: float | None = None,
) -> ImageAnalysisResult:
    """Executa análise de magic bytes, resolução, luminância BT.601 e variância Laplaciana 2D."""
    mime_type, extension = detect_image_signature(data)
    if mime_type is None or extension is None:
        return ImageAnalysisResult(
            passed=False,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr=(
                "Arquivo de imagem inválido ou corrompido. Envie uma foto real em formato JPG ou PNG."
            ),
            sharpness_score=None,
            brightness_score=None,
            width=None,
            height=None,
            mime_type=None,
            extension=None,
            metrics={"magic_valid": False},
        )

    try:
        with Image.open(BytesIO(data)) as raw_img:
            raw_img.load()
            return analyze_pil_image(
                raw_img,
                min_sharpness_score=min_sharpness_score,
                mime_type=mime_type,
                extension=extension,
            )
    except (UnidentifiedImageError, OSError, ValueError):
        return ImageAnalysisResult(
            passed=False,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr=(
                "Não foi possível decodificar esta imagem. Tire uma nova foto em JPG ou PNG."
            ),
            sharpness_score=None,
            brightness_score=None,
            width=None,
            height=None,
            mime_type=None,
            extension=None,
            metrics={"magic_valid": False},
        )
