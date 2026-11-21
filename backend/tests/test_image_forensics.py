from io import BytesIO
from pathlib import Path

from PIL import Image

from app.modules.image_forensics.analyzer import analyze_image_bytes

SAMPLE_DOCS_DIR = Path(__file__).resolve().parents[2] / "sample_docs"


def test_sharp_id_image_passes_with_high_margin() -> None:
    data = (SAMPLE_DOCS_DIR / "rg_nitido_valido.jpg").read_bytes()
    result = analyze_image_bytes(data, min_sharpness_score=85.0)
    assert result.passed is True
    assert result.rejection_code == "OK"
    assert result.sharpness_score is not None and result.sharpness_score > 350.0
    assert result.brightness_score is not None and 45.0 <= result.brightness_score <= 242.0
    assert result.mime_type == "image/jpeg"


def test_blurred_id_image_rejected_as_image_blurry() -> None:
    data = (SAMPLE_DOCS_DIR / "rg_borrado_invalido.jpg").read_bytes()
    result = analyze_image_bytes(data, min_sharpness_score=85.0)
    assert result.passed is False
    assert result.rejection_code == "IMAGE_BLURRY"
    assert result.sharpness_score is not None and result.sharpness_score < 25.0


def test_dark_id_image_rejected_as_too_dark() -> None:
    data = (SAMPLE_DOCS_DIR / "rg_escuro_invalido.jpg").read_bytes()
    result = analyze_image_bytes(data, min_sharpness_score=85.0)
    assert result.passed is False
    assert result.rejection_code == "IMAGE_TOO_DARK"
    assert result.brightness_score is not None and result.brightness_score < 45.0


def test_overexposed_image_rejected() -> None:
    white = Image.new("RGB", (1000, 800), (253, 253, 253))
    buf = BytesIO()
    white.save(buf, format="PNG")
    result = analyze_image_bytes(buf.getvalue())
    assert result.passed is False
    assert result.rejection_code == "IMAGE_OVEREXPOSED"


def test_low_resolution_image_rejected() -> None:
    small = Image.new("RGB", (640, 480), (180, 180, 180))
    buf = BytesIO()
    small.save(buf, format="JPEG")
    result = analyze_image_bytes(buf.getvalue())
    assert result.passed is False
    assert result.rejection_code == "LOW_RESOLUTION"


def test_fake_extension_magic_bytes_rejected() -> None:
    result = analyze_image_bytes(b"NOT_A_REAL_IMAGE_PAYLOAD_123456")
    assert result.passed is False
    assert result.rejection_code == "INVALID_FILE_SIGNATURE"
