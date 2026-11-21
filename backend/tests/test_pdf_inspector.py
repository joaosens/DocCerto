from io import BytesIO
from pathlib import Path

from pypdf import PdfWriter

from app.modules.pdf_inspector.br_validators import DEMO_CLIENT_CPF
from app.modules.pdf_inspector.pdf_reader import inspect_pdf_bytes

SAMPLE_DOCS_DIR = Path(__file__).resolve().parents[2] / "sample_docs"


def test_valid_residence_pdf_passes() -> None:
    data = (SAMPLE_DOCS_DIR / "comprovante_residencia_valido.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        min_pages=1,
        max_pages=5,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
        required_keywords=["ENERGIA", "AGUA", "INTERNET", "CONTA", "FATURA"],
        max_age_days=90,
    )
    assert result.passed is True
    assert result.rejection_code == "OK"
    assert result.page_count == 1
    assert result.detected_tax_id == DEMO_CLIENT_CPF
    assert result.detected_doc_date is not None


def test_password_protected_pdf_rejected() -> None:
    data = (SAMPLE_DOCS_DIR / "fatura_protegida_senha.pdf").read_bytes()
    result = inspect_pdf_bytes(data)
    assert result.passed is False
    assert result.rejection_code == "PDF_PASSWORD_PROTECTED"


def test_expired_bill_pdf_rejected() -> None:
    data = (SAMPLE_DOCS_DIR / "comprovante_vencido_2023.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
        required_keywords=["ENERGIA", "FATURA", "CONTA"],
        max_age_days=90,
    )
    assert result.passed is False
    assert result.rejection_code == "DOCUMENT_EXPIRED"


def test_other_cpf_pdf_rejected_as_tax_id_mismatch() -> None:
    data = (SAMPLE_DOCS_DIR / "certidao_outro_cpf.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
        required_keywords=["CERTIDAO", "NEGATIVA"],
    )
    assert result.passed is False
    assert result.rejection_code == "TAX_ID_MISMATCH"


def test_missing_required_keywords_rejected() -> None:
    data = (SAMPLE_DOCS_DIR / "comprovante_residencia_valido.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        required_keywords=["CERTIDAO", "NEGATIVA", "DEBITOS"],
    )
    assert result.passed is False
    assert result.rejection_code == "MISSING_REQUIRED_KEYWORDS"


def test_invalid_page_count_rejected() -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.add_blank_page(width=200, height=200)
    writer.add_blank_page(width=200, height=200)
    buf = BytesIO()
    writer.write(buf)
    result = inspect_pdf_bytes(buf.getvalue(), min_pages=1, max_pages=2)
    assert result.passed is False
    assert result.rejection_code == "INVALID_PAGE_COUNT"


def test_corrupted_pdf_signature_rejected() -> None:
    result = inspect_pdf_bytes(b"FAKE-PDF-BYTES")
    assert result.passed is False
    assert result.rejection_code == "INVALID_FILE_SIGNATURE"


def test_blank_pdf_rejected_as_empty_or_unreadable() -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=595, height=842)
    buf = BytesIO()
    writer.write(buf)
    result = inspect_pdf_bytes(
        buf.getvalue(),
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
    )
    assert result.passed is False
    assert result.rejection_code == "PDF_EMPTY_OR_UNREADABLE"


def test_blurry_scanned_pdf_rejected_as_image_blurry() -> None:
    data = (SAMPLE_DOCS_DIR / "scan_pdf_borrado_invalido.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        min_sharpness_score=85.0,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
    )
    assert result.passed is False
    assert result.rejection_code == "IMAGE_BLURRY"
    assert result.sharpness_score is not None and result.sharpness_score < 25.0


def test_crisp_scanned_pdf_routed_to_assisted_review() -> None:
    data = (SAMPLE_DOCS_DIR / "scan_pdf_nitido_sem_texto.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        min_sharpness_score=85.0,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
        required_keywords=["ENERGIA", "FATURA"],
        max_age_days=90,
        allow_scanned_assisted_review=True,
    )
    assert result.passed is True
    assert result.requires_assisted_review is True
    assert result.rejection_code == "SCANNED_PDF_ASSISTED_REVIEW"
    assert result.sharpness_score is not None and result.sharpness_score > 350.0
    assert result.brightness_score is not None and 45.0 <= result.brightness_score <= 242.0


def test_crisp_scanned_pdf_rejected_when_assisted_review_disabled() -> None:
    data = (SAMPLE_DOCS_DIR / "scan_pdf_nitido_sem_texto.pdf").read_bytes()
    result = inspect_pdf_bytes(
        data,
        min_sharpness_score=85.0,
        must_match_target_tax_id=True,
        target_tax_id=DEMO_CLIENT_CPF,
        allow_scanned_assisted_review=False,
    )
    assert result.passed is False
    assert result.requires_assisted_review is False
    assert result.rejection_code == "SCANNED_PDF_NO_TEXT_LAYER"


def test_crisp_scanned_pdf_without_text_rules_passes_directly() -> None:
    data = (SAMPLE_DOCS_DIR / "scan_pdf_nitido_sem_texto.pdf").read_bytes()
    result = inspect_pdf_bytes(data, min_sharpness_score=85.0)
    assert result.passed is True
    assert result.requires_assisted_review is False
    assert result.rejection_code == "OK"
    assert result.sharpness_score is not None and result.sharpness_score > 350.0
