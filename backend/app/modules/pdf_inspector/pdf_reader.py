"""Inspeção estrutural, textual, óptica (PDF escaneado), de titularidade (CPF/CNPJ) e temporal de PDFs."""

from __future__ import annotations

import datetime
from dataclasses import dataclass
from io import BytesIO
from typing import Any

from PIL import Image
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.config import get_settings
from app.modules.image_forensics.analyzer import analyze_pil_image
from app.modules.pdf_inspector.br_validators import (
    extract_ptbr_dates,
    extract_valid_tax_ids,
    format_tax_id,
    only_digits,
    strip_accents_upper,
)

PDF_MAGIC = b"%PDF-"
FUTURE_DUE_DATE_TOLERANCE_DAYS = 35


@dataclass(slots=True)
class PdfInspectionResult:
    passed: bool
    rejection_code: str
    message_ptbr: str
    page_count: int | None
    detected_tax_id: str | None
    detected_doc_date: str | None
    extracted_text_length: int
    metrics: dict[str, Any]
    requires_assisted_review: bool = False
    sharpness_score: float | None = None
    brightness_score: float | None = None


def _extract_page_pil_images(page: Any) -> list[Image.Image]:
    """Extrai imagens decodificáveis embarcadas em uma página PDF via pypdf."""
    decoded: list[Image.Image] = []
    try:
        page_images = list(page.images)
    except Exception:
        return decoded

    for img_file in page_images:
        try:
            pil_img = img_file.image
            if isinstance(pil_img, Image.Image):
                decoded.append(pil_img)
        except Exception:
            continue
    return decoded


def inspect_pdf_bytes(
    data: bytes,
    *,
    min_pages: int = 1,
    max_pages: int = 10,
    min_sharpness_score: float | None = None,
    must_match_target_tax_id: bool = False,
    target_tax_id: str | None = None,
    required_keywords: list[str] | None = None,
    max_age_days: int | None = None,
    allow_scanned_assisted_review: bool = True,
    today: datetime.date | None = None,
) -> PdfInspectionResult:
    """Executa validação determinística completa em um arquivo PDF (nativo ou escaneado)."""
    settings = get_settings()
    resolved_min_sharpness = (
        float(min_sharpness_score)
        if min_sharpness_score is not None
        else float(settings.DEFAULT_MIN_SHARPNESS_SCORE)
    )
    future_due_date_tolerance_days = settings.PDF_FUTURE_DUE_DATE_TOLERANCE_DAYS

    if not data.startswith(PDF_MAGIC):
        return PdfInspectionResult(
            passed=False,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Arquivo PDF inválido ou assinatura %PDF- ausente.",
            page_count=None,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            metrics={"magic_valid": False},
        )

    try:
        reader = PdfReader(BytesIO(data), strict=False)
    except (PdfReadError, Exception):
        return PdfInspectionResult(
            passed=False,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Não foi possível abrir o PDF. O arquivo pode estar corrompido.",
            page_count=None,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            metrics={"magic_valid": False},
        )

    if reader.is_encrypted:
        return PdfInspectionResult(
            passed=False,
            rejection_code="PDF_PASSWORD_PROTECTED",
            message_ptbr=(
                "Este PDF exige senha para abrir — exporte a versão aberta ou desbloqueada antes de enviar."
            ),
            page_count=None,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            metrics={"is_encrypted": True},
        )

    try:
        page_count = len(reader.pages)
    except Exception:
        return PdfInspectionResult(
            passed=False,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Estrutura de páginas do PDF ilegível ou corrompida.",
            page_count=None,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            metrics={"magic_valid": False},
        )

    if page_count < min_pages or page_count > max_pages:
        return PdfInspectionResult(
            passed=False,
            rejection_code="INVALID_PAGE_COUNT",
            message_ptbr=(
                f"Quantidade de páginas fora do permitido ({page_count} página(s); "
                f"aceito entre {min_pages} e {max_pages})."
            ),
            page_count=page_count,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            metrics={
                "page_count": page_count,
                "min_pages": min_pages,
                "max_pages": max_pages,
            },
        )

    extracted_parts: list[str] = []
    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        if text:
            extracted_parts.append(text)
    extracted_text = "\n".join(extracted_parts)
    text_len = len(extracted_text.strip())

    clean_keywords = [
        strip_accents_upper(kw.strip())
        for kw in (required_keywords or [])
        if kw and kw.strip()
    ]

    metrics: dict[str, Any] = {
        "page_count": page_count,
        "extracted_text_length": text_len,
        "is_encrypted": False,
    }

    # 0. PDF sem camada de texto: inspeção de imagens embutidas (escaneado vs em branco)
    if text_len == 0:
        sharpness_scores: list[float] = []
        brightness_scores: list[float] = []
        total_images_found = 0

        for page_idx, page in enumerate(reader.pages, start=1):
            page_imgs = _extract_page_pil_images(page)
            if not page_imgs:
                continue
            total_images_found += len(page_imgs)
            dominant = max(page_imgs, key=lambda im: im.size[0] * im.size[1])
            img_res = analyze_pil_image(
                dominant,
                min_sharpness_score=resolved_min_sharpness,
                mime_type="application/pdf",
                extension=".pdf",
            )
            if not img_res.passed:
                return PdfInspectionResult(
                    passed=False,
                    rejection_code=img_res.rejection_code,
                    message_ptbr=img_res.message_ptbr,
                    page_count=page_count,
                    detected_tax_id=None,
                    detected_doc_date=None,
                    extracted_text_length=0,
                    requires_assisted_review=False,
                    sharpness_score=img_res.sharpness_score,
                    brightness_score=img_res.brightness_score,
                    metrics={
                        **metrics,
                        **img_res.metrics,
                        "is_scanned_pdf": True,
                        "scanned_page_index": page_idx,
                    },
                )
            if img_res.sharpness_score is not None:
                sharpness_scores.append(img_res.sharpness_score)
            if img_res.brightness_score is not None:
                brightness_scores.append(img_res.brightness_score)

        if total_images_found == 0 or not sharpness_scores:
            return PdfInspectionResult(
                passed=False,
                rejection_code="PDF_EMPTY_OR_UNREADABLE",
                message_ptbr="PDF em branco ou sem camada de texto/imagem legível.",
                page_count=page_count,
                detected_tax_id=None,
                detected_doc_date=None,
                extracted_text_length=0,
                requires_assisted_review=False,
                metrics={
                    **metrics,
                    "is_scanned_pdf": False,
                    "embedded_images_count": 0,
                },
            )

        agg_sharpness = min(sharpness_scores)
        agg_brightness = sum(brightness_scores) / len(brightness_scores) if brightness_scores else 0.0
        metrics.update(
            {
                "is_scanned_pdf": True,
                "embedded_images_count": total_images_found,
                "scanned_pages_checked": len(sharpness_scores),
                "sharpness_score": round(agg_sharpness, 2),
                "brightness_score": round(agg_brightness, 2),
                "min_sharpness_score": resolved_min_sharpness,
            }
        )

        requires_text_checks = bool(
            must_match_target_tax_id or clean_keywords or max_age_days is not None
        )
        if requires_text_checks:
            if allow_scanned_assisted_review:
                return PdfInspectionResult(
                    passed=True,
                    rejection_code="SCANNED_PDF_ASSISTED_REVIEW",
                    message_ptbr=(
                        f"PDF escaneado aprovado na qualidade óptica (nitidez {agg_sharpness:.0f}) "
                        "e encaminhado para revisão assistida do analista."
                    ),
                    page_count=page_count,
                    detected_tax_id=None,
                    detected_doc_date=None,
                    extracted_text_length=0,
                    requires_assisted_review=True,
                    sharpness_score=agg_sharpness,
                    brightness_score=agg_brightness,
                    metrics={**metrics, "requires_assisted_review": True},
                )
            return PdfInspectionResult(
                passed=False,
                rejection_code="SCANNED_PDF_NO_TEXT_LAYER",
                message_ptbr=(
                    "Esta regra exige PDF digital nativo com camada de texto selecionável — "
                    "PDF escaneado como imagem não pode ser verificado automaticamente neste item."
                ),
                page_count=page_count,
                detected_tax_id=None,
                detected_doc_date=None,
                extracted_text_length=0,
                requires_assisted_review=False,
                sharpness_score=agg_sharpness,
                brightness_score=agg_brightness,
                metrics={**metrics, "requires_assisted_review": False},
            )

        return PdfInspectionResult(
            passed=True,
            rejection_code="OK",
            message_ptbr=(
                f"PDF escaneado aprovado na conferência óptica ({page_count} página(s), nitidez {agg_sharpness:.0f})."
            ),
            page_count=page_count,
            detected_tax_id=None,
            detected_doc_date=None,
            extracted_text_length=0,
            requires_assisted_review=False,
            sharpness_score=agg_sharpness,
            brightness_score=agg_brightness,
            metrics=metrics,
        )

    detected_tax_id: str | None = None
    detected_doc_date: str | None = None

    # 1. Conferência de CPF/CNPJ quando houver camada de texto nativa
    if must_match_target_tax_id and target_tax_id:
        target_digits = only_digits(target_tax_id)
        doc_digits = only_digits(extracted_text)
        valid_ids = extract_valid_tax_ids(extracted_text)
        metrics["detected_tax_ids"] = valid_ids

        if target_digits in doc_digits or target_digits in valid_ids:
            detected_tax_id = target_digits
        else:
            other_id = next((item for item in valid_ids if item != target_digits), None)
            if other_id:
                msg = (
                    f"Documento pertence a outro titular ({format_tax_id(other_id)}). "
                    f"Envie o documento emitido para {format_tax_id(target_digits)}."
                )
            else:
                msg = (
                    f"Não localizamos o CPF/CNPJ do titular ({format_tax_id(target_digits)}) no PDF enviado. "
                    "Confira se você anexou o documento correto."
                )
            return PdfInspectionResult(
                passed=False,
                rejection_code="TAX_ID_MISMATCH",
                message_ptbr=msg,
                page_count=page_count,
                detected_tax_id=other_id,
                detected_doc_date=None,
                extracted_text_length=text_len,
                metrics=metrics,
            )

    # 2. Palavras-chave obrigatórias (insensível a acentos e caixa)
    if clean_keywords:
        normalized_text = strip_accents_upper(extracted_text)
        matched_keywords = [kw for kw in clean_keywords if kw in normalized_text]
        metrics["matched_keywords"] = matched_keywords
        if not matched_keywords:
            sample_terms = ", ".join((required_keywords or [])[:4])
            return PdfInspectionResult(
                passed=False,
                rejection_code="MISSING_REQUIRED_KEYWORDS",
                message_ptbr=(
                    "O conteúdo deste PDF não corresponde ao tipo de documento exigido "
                    f"(não foram encontrados termos esperados como: {sample_terms})."
                ),
                page_count=page_count,
                detected_tax_id=detected_tax_id,
                detected_doc_date=None,
                extracted_text_length=text_len,
                metrics=metrics,
            )

    # 3. Janela de validade temporal (max_age_days)
    if max_age_days is not None:
        reference_today = today or datetime.date.today()
        found_dates = extract_ptbr_dates(extracted_text)
        metrics["found_dates"] = [d.isoformat() for d in found_dates]

        # Aceita datas até N dias no futuro (ex.: data de vencimento de fatura do mês seguinte)
        plausible_dates = [
            d for d in found_dates if (reference_today - d).days >= -future_due_date_tolerance_days
        ]
        if not plausible_dates:
            return PdfInspectionResult(
                passed=False,
                rejection_code="DOCUMENT_EXPIRED",
                message_ptbr=(
                    "Não foi possível confirmar uma data de emissão recente neste documento "
                    f"(validade máxima exigida: {max_age_days} dias)."
                ),
                page_count=page_count,
                detected_tax_id=detected_tax_id,
                detected_doc_date=None,
                extracted_text_length=text_len,
                metrics=metrics,
            )

        newest_date = max(plausible_dates)
        age_days = (reference_today - newest_date).days
        detected_doc_date = newest_date.isoformat()
        metrics["newest_date"] = detected_doc_date
        metrics["age_days"] = age_days
        metrics["max_age_days"] = max_age_days

        if age_days > max_age_days:
            return PdfInspectionResult(
                passed=False,
                rejection_code="DOCUMENT_EXPIRED",
                message_ptbr=(
                    f"Documento vencido ou antigo (data mais recente detectada: "
                    f"{newest_date.strftime('%d/%m/%Y')}, há {age_days} dias; máximo aceito: {max_age_days} dias)."
                ),
                page_count=page_count,
                detected_tax_id=detected_tax_id,
                detected_doc_date=detected_doc_date,
                extracted_text_length=text_len,
                metrics=metrics,
            )

    return PdfInspectionResult(
        passed=True,
        rejection_code="OK",
        message_ptbr=f"PDF aprovado ({page_count} página(s), integridade e dados conferidos).",
        page_count=page_count,
        detected_tax_id=detected_tax_id,
        detected_doc_date=detected_doc_date,
        extracted_text_length=text_len,
        metrics=metrics,
    )
