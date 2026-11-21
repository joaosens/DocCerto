"""Rotas públicas do Portal do Cliente (/api/public/c/{token}) e amostras de teste."""

from __future__ import annotations

import datetime
import hashlib
import json
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse, Response
from fpdf import FPDF
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import (
    CollectionRequest,
    PlaybookTemplate,
    RequirementRule,
    SubmittedItem,
    Tenant,
    ValidationAttemptLog,
    utcnow,
)
from app.modules.image_forensics.analyzer import JPEG_MAGIC, PNG_MAGIC, analyze_image_bytes
from app.modules.pdf_inspector.br_validators import format_tax_id, mask_tax_id
from app.modules.pdf_inspector.pdf_reader import PDF_MAGIC, inspect_pdf_bytes
from app.schemas.api import (
    ClientBlockTelemetryCreate,
    ClientBlockTelemetryResponse,
    PublicPortalChecklistRead,
    PublicPortalRuleItemRead,
    RequirementRuleRead,
    SampleDocInfoRead,
    UploadAcceptedResponse,
)
from app.seed import ensure_sample_docs

router = APIRouter(prefix="/api/public", tags=["Public Portal"])

HTTP_422 = getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422)

_SAMPLE_CATALOG: list[dict[str, str | None]] = [
    {
        "filename": "rg_nitido_valido.jpg",
        "label": "Foto Nítida Válida (RG/CNH)",
        "description": "JPEG 1200x800 com excelente foco e luminosidade equilibrada.",
        "kind": "VALID",
        "expected_outcome": "OK",
        "recommended_rule_code": "DOC_IDENTIDADE",
    },
    {
        "filename": "rg_borrado_invalido.jpg",
        "label": "Testar Foto Borrada",
        "description": "Foto fora de foco (GaussianBlur) — deve barrar por nitidez insuficiente.",
        "kind": "INVALID",
        "expected_outcome": "IMAGE_BLURRY",
        "recommended_rule_code": "DOC_IDENTIDADE",
    },
    {
        "filename": "rg_escuro_invalido.jpg",
        "label": "Testar Foto Escura",
        "description": "Foto subexposta em ambiente sem iluminação — deve barrar por luminância baixa.",
        "kind": "INVALID",
        "expected_outcome": "IMAGE_TOO_DARK",
        "recommended_rule_code": "DOC_IDENTIDADE",
    },
    {
        "filename": "comprovante_residencia_valido.pdf",
        "label": "Comprovante Residência Válido",
        "description": "Fatura PDF recente, sem senha, emitida no CPF do titular.",
        "kind": "VALID",
        "expected_outcome": "OK",
        "recommended_rule_code": "COMP_ENDERECO",
    },
    {
        "filename": "comprovante_vencido_2023.pdf",
        "label": "Testar PDF Vencido (2023)",
        "description": "Conta de energia antiga de 10/03/2023 — deve barrar por expiração (>90 dias).",
        "kind": "INVALID",
        "expected_outcome": "DOCUMENT_EXPIRED",
        "recommended_rule_code": "COMP_ENDERECO",
    },
    {
        "filename": "fatura_protegida_senha.pdf",
        "label": "Testar PDF com Senha",
        "description": "Fatura bancária criptografada (/Encrypt) — deve barrar na hora.",
        "kind": "INVALID",
        "expected_outcome": "PDF_PASSWORD_PROTECTED",
        "recommended_rule_code": "COMP_ENDERECO",
    },
    {
        "filename": "certidao_outro_cpf.pdf",
        "label": "Testar CPF de Terceiro",
        "description": "Certidão PDF válida porém emitida em CPF divergente do cliente.",
        "kind": "INVALID",
        "expected_outcome": "TAX_ID_MISMATCH",
        "recommended_rule_code": "CND_FEDERAL",
    },
    {
        "filename": "certidao_negativa_valida.pdf",
        "label": "Certidão Negativa Válida",
        "description": "Certidão PDF oficial recente no CPF do titular.",
        "kind": "VALID",
        "expected_outcome": "OK",
        "recommended_rule_code": "CND_FEDERAL",
    },
    {
        "filename": "scan_pdf_nitido_sem_texto.pdf",
        "label": "Testar PDF Escaneado Nítido",
        "description": "PDF somente-imagem sem camada de texto — passa na ótica e vai para Revisão Assistida.",
        "kind": "VALID",
        "expected_outcome": "SCANNED_PDF_ASSISTED_REVIEW",
        "recommended_rule_code": "COMP_ENDERECO",
    },
    {
        "filename": "scan_pdf_borrado_invalido.pdf",
        "label": "Testar PDF Escaneado Borrado",
        "description": "PDF somente-imagem com foto desfocada — barrado pelo motor Laplaciano.",
        "kind": "INVALID",
        "expected_outcome": "IMAGE_BLURRY",
        "recommended_rule_code": "COMP_ENDERECO",
    },
]


def _rule_to_schema(rule: RequirementRule) -> RequirementRuleRead:
    return RequirementRuleRead(
        id=rule.id or 0,
        template_id=rule.template_id,
        code=rule.code,
        title=rule.title,
        instructions=rule.instructions,
        sort_order=rule.sort_order,
        allowed_formats=rule.allowed_formats,
        min_pages=rule.min_pages,
        max_pages=rule.max_pages,
        min_sharpness_score=rule.min_sharpness_score,
        must_match_target_tax_id=rule.must_match_target_tax_id,
        required_keywords_csv=rule.required_keywords_csv,
        max_age_days=rule.max_age_days,
        allow_scanned_pdf_assisted_review=rule.allow_scanned_pdf_assisted_review,
    )


def _item_to_public_schema(rule: RequirementRule, item: SubmittedItem | None) -> PublicPortalRuleItemRead:
    return PublicPortalRuleItemRead(
        rule=_rule_to_schema(rule),
        status=item.status if item else "MISSING",
        original_filename=item.original_filename if item else None,
        canonical_filename=item.canonical_filename if item else None,
        mime_type=item.mime_type if item else None,
        size_bytes=item.size_bytes if item else None,
        file_sha256=item.file_sha256 if item else None,
        sharpness_score=item.sharpness_score if item else None,
        brightness_score=item.brightness_score if item else None,
        page_count=item.page_count if item else 0,
        detected_tax_id=item.detected_tax_id if item else None,
        detected_doc_date=item.detected_doc_date if item else None,
        validated_at=item.validated_at if item else None,
        purged_at=item.purged_at if item else None,
        review_notes=item.review_notes if item else None,
    )


def _load_request_and_rule(
    session: Session,
    public_token: str,
    rule_id: int,
) -> tuple[CollectionRequest, RequirementRule]:
    req = session.exec(
        select(CollectionRequest).where(CollectionRequest.public_token == public_token)
    ).first()
    if req is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link de coleta inválido ou expirado.")

    rule = session.get(RequirementRule, rule_id)
    if rule is None or rule.template_id != req.template_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item de documento não encontrado neste checklist.")

    return req, rule


def _record_rejection(
    *,
    session: Session,
    req: CollectionRequest,
    rule: RequirementRule,
    filename: str,
    rejection_code: str,
    message_ptbr: str,
    metrics: dict,
) -> JSONResponse:
    req.blocked_attempts_count += 1
    session.add(req)
    session.add(
        ValidationAttemptLog(
            request_id=req.id or 0,
            rule_id=rule.id or 0,
            attempted_filename=filename[:255],
            passed=False,
            rejection_code=rejection_code,
            rejection_reason_ptbr=message_ptbr[:600],
            measured_metrics_json=json.dumps(metrics),
            attempted_at=utcnow(),
        )
    )
    session.commit()
    return JSONResponse(
        status_code=HTTP_422,
        content={
            "passed": False,
            "rejection_code": rejection_code,
            "message_ptbr": message_ptbr,
            "metrics": metrics,
        },
    )


def _render_adapted_valid_pdf(req: CollectionRequest, rule: RequirementRule) -> bytes:
    """Gera PDF válido compatível com um link recém-criado durante demonstração 1-clique."""
    today = datetime.date.today()
    keywords = [kw.strip() for kw in (rule.required_keywords_csv or "").split("|") if kw.strip()]
    keyword_banner = " ".join(keywords[:4]) if keywords else "DOCUMENTO COMPROBATORIO DIGITAL"

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.add_page()
    pdf.set_font("Helvetica", style="B", size=14)
    pdf.cell(0, 10, f"DOCCERTO DEMO - {rule.code}".encode("latin-1", "replace").decode("latin-1"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=11)
    lines = [
        f"Documento: {rule.title}",
        f"Titular: {req.client_name}",
        f"CPF/CNPJ do Titular: {format_tax_id(req.target_tax_id)}",
        f"Data de Emissao: {today.strftime('%d/%m/%Y')}",
        f"Palavras-chave de Auditoria: {keyword_banner}",
        "Documento valido emitido para validacao deterministica do onboarding.",
    ]
    for line in lines:
        pdf.multi_cell(0, 7, line.encode("latin-1", "replace").decode("latin-1"), new_x="LMARGIN", new_y="NEXT")
    return bytes(pdf.output())


@router.get("/c/{public_token}", response_model=PublicPortalChecklistRead)
def get_public_checklist(
    public_token: str,
    session: Session = Depends(get_session),
) -> PublicPortalChecklistRead:
    req = session.exec(
        select(CollectionRequest).where(CollectionRequest.public_token == public_token)
    ).first()
    if req is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Link de coleta inválido ou expirado.")

    template = session.get(PlaybookTemplate, req.template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template não encontrado.")

    rules = list(
        session.exec(
            select(RequirementRule)
            .where(RequirementRule.template_id == req.template_id)
            .order_by(RequirementRule.sort_order, RequirementRule.id)
        ).all()
    )
    items_by_rule = {
        item.rule_id: item
        for item in session.exec(select(SubmittedItem).where(SubmittedItem.request_id == req.id)).all()
    }

    portal_items = [_item_to_public_schema(rule, items_by_rule.get(rule.id or -1)) for rule in rules]
    validated_count = sum(1 for item in portal_items if item.status == "VALIDATED")
    assisted_count = sum(1 for item in portal_items if item.status == "PENDING_ASSISTED_REVIEW")
    tax_type = "CNPJ" if len(req.target_tax_id) == 14 else "CPF"

    return PublicPortalChecklistRead(
        protocol_code=req.protocol_code,
        public_token=req.public_token,
        client_name=req.client_name,
        target_tax_id_masked=mask_tax_id(req.target_tax_id),
        target_tax_id_type=tax_type,
        template_name=template.name,
        template_sector=template.sector,
        template_description=template.description,
        status=req.status,
        blocked_attempts_count=req.blocked_attempts_count,
        validated_items_count=validated_count,
        assisted_review_items_count=assisted_count,
        total_items_count=len(rules),
        items=portal_items,
    )


@router.post("/c/{public_token}/rules/{rule_id}/upload", response_model=UploadAcceptedResponse)
async def upload_and_validate_document(
    public_token: str,
    rule_id: int,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    settings = get_settings()
    req, rule = _load_request_and_rule(session, public_token, rule_id)
    original_filename = file.filename or "documento"
    data = await file.read()

    if not data:
        return _record_rejection(
            session=session,
            req=req,
            rule=rule,
            filename=original_filename,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="O arquivo enviado está vazio (0 bytes). Selecione um arquivo válido.",
            metrics={"size_bytes": 0},
        )

    if len(data) > settings.max_upload_bytes:
        return _record_rejection(
            session=session,
            req=req,
            rule=rule,
            filename=original_filename,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr=f"Arquivo excede o limite de {settings.MAX_UPLOAD_MB} MB.",
            metrics={"size_bytes": len(data), "max_bytes": settings.max_upload_bytes},
        )

    is_pdf = data.startswith(PDF_MAGIC)
    is_image = data.startswith(JPEG_MAGIC) or data.startswith(PNG_MAGIC)

    if not is_pdf and not is_image:
        return _record_rejection(
            session=session,
            req=req,
            rule=rule,
            filename=original_filename,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Formato não suportado pelos bytes reais do arquivo. Envie JPG, PNG ou PDF válido.",
            metrics={"size_bytes": len(data), "magic_valid": False},
        )

    if rule.allowed_formats == "IMAGE_ONLY" and not is_image:
        return _record_rejection(
            session=session,
            req=req,
            rule=rule,
            filename=original_filename,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Este documento exige foto ou imagem (JPG ou PNG). Arquivos PDF não são aceitos neste item.",
            metrics={"allowed_formats": rule.allowed_formats, "detected": "PDF"},
        )

    if rule.allowed_formats == "PDF_ONLY" and not is_pdf:
        return _record_rejection(
            session=session,
            req=req,
            rule=rule,
            filename=original_filename,
            rejection_code="INVALID_FILE_SIGNATURE",
            message_ptbr="Este documento exige arquivo PDF digital original. Fotos JPG/PNG não são aceitas neste item.",
            metrics={"allowed_formats": rule.allowed_formats, "detected": "IMAGE"},
        )

    requires_assisted_review = False
    accepted_code = "OK"

    if is_image:
        img_res = analyze_image_bytes(data, min_sharpness_score=float(rule.min_sharpness_score))
        if not img_res.passed:
            return _record_rejection(
                session=session,
                req=req,
                rule=rule,
                filename=original_filename,
                rejection_code=img_res.rejection_code,
                message_ptbr=img_res.message_ptbr,
                metrics=img_res.metrics,
            )

        ext = img_res.extension or ".jpg"
        mime_type = img_res.mime_type or "image/jpeg"
        sharpness = int(round(img_res.sharpness_score or 0))
        brightness = int(round(img_res.brightness_score or 0))
        page_count = 1
        detected_tax_id = None
        detected_doc_date = None
        validation_message = img_res.message_ptbr
        metrics = img_res.metrics
    else:
        keywords = [kw for kw in (rule.required_keywords_csv or "").split("|") if kw.strip()]
        pdf_res = inspect_pdf_bytes(
            data,
            min_pages=rule.min_pages,
            max_pages=rule.max_pages,
            min_sharpness_score=float(rule.min_sharpness_score),
            must_match_target_tax_id=rule.must_match_target_tax_id,
            target_tax_id=req.target_tax_id,
            required_keywords=keywords,
            max_age_days=rule.max_age_days,
            allow_scanned_assisted_review=rule.allow_scanned_pdf_assisted_review,
        )
        if not pdf_res.passed:
            return _record_rejection(
                session=session,
                req=req,
                rule=rule,
                filename=original_filename,
                rejection_code=pdf_res.rejection_code,
                message_ptbr=pdf_res.message_ptbr,
                metrics=pdf_res.metrics,
            )

        ext = ".pdf"
        mime_type = "application/pdf"
        sharpness = int(round(pdf_res.sharpness_score)) if pdf_res.sharpness_score is not None else None
        brightness = int(round(pdf_res.brightness_score)) if pdf_res.brightness_score is not None else None
        page_count = pdf_res.page_count or 1
        detected_tax_id = pdf_res.detected_tax_id
        detected_doc_date = pdf_res.detected_doc_date
        validation_message = pdf_res.message_ptbr
        metrics = pdf_res.metrics
        requires_assisted_review = pdf_res.requires_assisted_review
        accepted_code = pdf_res.rejection_code if requires_assisted_review else "OK"

    sha256 = hashlib.sha256(data).hexdigest()
    canonical_filename = f"{rule.sort_order:02d}_{rule.code}_{req.target_tax_id}{ext}"
    req_dir = settings.STORAGE_DIR / f"tenant_{req.tenant_id}" / req.protocol_code
    req_dir.mkdir(parents=True, exist_ok=True)
    dest_path = req_dir / canonical_filename
    dest_path.write_bytes(data)

    now = utcnow()
    item = session.exec(
        select(SubmittedItem).where(
            SubmittedItem.request_id == req.id,
            SubmittedItem.rule_id == rule.id,
        )
    ).first()
    if item is None:
        item = SubmittedItem(request_id=req.id or 0, rule_id=rule.id or 0)

    item.status = "PENDING_ASSISTED_REVIEW" if requires_assisted_review else "VALIDATED"
    item.original_filename = original_filename[:255]
    item.canonical_filename = canonical_filename
    item.stored_path = str(dest_path)
    item.mime_type = mime_type
    item.size_bytes = len(data)
    item.file_sha256 = sha256
    item.sharpness_score = sharpness
    item.brightness_score = brightness
    item.page_count = page_count
    item.detected_tax_id = detected_tax_id
    item.detected_doc_date = detected_doc_date
    item.validated_at = None if requires_assisted_review else now
    item.purged_at = None
    item.review_notes = None
    session.add(item)

    session.add(
        ValidationAttemptLog(
            request_id=req.id or 0,
            rule_id=rule.id or 0,
            attempted_filename=original_filename[:255],
            passed=True,
            rejection_code=accepted_code,
            rejection_reason_ptbr=validation_message[:600],
            measured_metrics_json=json.dumps(metrics),
            attempted_at=now,
        )
    )
    session.commit()
    session.refresh(item)

    all_rules = list(
        session.exec(select(RequirementRule).where(RequirementRule.template_id == req.template_id)).all()
    )
    all_items = list(
        session.exec(select(SubmittedItem).where(SubmittedItem.request_id == req.id)).all()
    )
    status_by_rule = {sub.rule_id: sub.status for sub in all_items}
    request_completed = all(status_by_rule.get(r.id) == "VALIDATED" for r in all_rules)
    all_submitted = all(
        status_by_rule.get(r.id) in {"VALIDATED", "PENDING_ASSISTED_REVIEW"}
        for r in all_rules
    )
    any_assisted = any(
        status_by_rule.get(r.id) == "PENDING_ASSISTED_REVIEW"
        for r in all_rules
    )

    if req.status != "COMPLETED_ARCHIVED":
        if request_completed:
            req.status = "READY_FOR_REVIEW"
            if req.completed_at is None:
                req.completed_at = now
            tenant = session.get(Tenant, req.tenant_id)
            retention_days = tenant.lgpd_retention_days if tenant else settings.DEFAULT_LGPD_RETENTION_DAYS
            req.expires_at = req.completed_at + datetime.timedelta(days=retention_days)
        elif all_submitted and any_assisted:
            req.status = "PENDING_ASSISTED_REVIEW"
            req.completed_at = None
        else:
            req.status = "PENDING_CLIENT"
            req.completed_at = None
        req.files_purged_at = None
        session.add(req)
        session.commit()
        session.refresh(req)

    return UploadAcceptedResponse(
        passed=True,
        requires_assisted_review=requires_assisted_review,
        rejection_code=accepted_code,
        message_ptbr=validation_message,
        metrics={**metrics, "file_sha256": sha256},
        item=_item_to_public_schema(rule, item),
        request_completed=request_completed,
        request_status=req.status,
    )


@router.post("/c/{public_token}/rules/{rule_id}/client-block", response_model=ClientBlockTelemetryResponse)
def record_client_prevalidation_block(
    public_token: str,
    rule_id: int,
    payload: ClientBlockTelemetryCreate,
    session: Session = Depends(get_session),
) -> ClientBlockTelemetryResponse:
    req, rule = _load_request_and_rule(session, public_token, rule_id)
    req.blocked_attempts_count += 1
    session.add(req)
    session.add(
        ValidationAttemptLog(
            request_id=req.id or 0,
            rule_id=rule.id or 0,
            attempted_filename=payload.attempted_filename[:255],
            passed=False,
            rejection_code=payload.rejection_code[:60],
            rejection_reason_ptbr=f"[Bloqueio instantâneo no navegador] {payload.message_ptbr}"[:600],
            measured_metrics_json=json.dumps({**payload.metrics, "source": "client_canvas_prevalidator"}),
            attempted_at=utcnow(),
        )
    )
    session.commit()
    session.refresh(req)
    return ClientBlockTelemetryResponse(
        recorded=True,
        blocked_attempts_count=req.blocked_attempts_count,
    )


@router.get("/samples", response_model=list[SampleDocInfoRead])
def list_sample_docs() -> list[SampleDocInfoRead]:
    settings = get_settings()
    samples = ensure_sample_docs(settings.SAMPLE_DOCS_DIR)
    result: list[SampleDocInfoRead] = []
    for entry in _SAMPLE_CATALOG:
        fname = str(entry["filename"])
        path = samples.get(fname) or (settings.SAMPLE_DOCS_DIR / fname)
        if not path.exists():
            continue
        result.append(
            SampleDocInfoRead(
                filename=fname,
                label=str(entry["label"]),
                description=str(entry["description"]),
                kind="VALID" if entry["kind"] == "VALID" else "INVALID",
                expected_outcome=str(entry["expected_outcome"]),
                recommended_rule_code=entry["recommended_rule_code"],
                size_bytes=path.stat().st_size,
            )
        )
    return result


@router.get("/samples/{filename}")
def download_sample_doc(
    filename: str,
    public_token: str | None = Query(default=None),
    rule_id: int | None = Query(default=None),
    session: Session = Depends(get_session),
) -> Response:
    settings = get_settings()
    ensure_sample_docs(settings.SAMPLE_DOCS_DIR)

    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nome de arquivo inválido.")

    target_path = (settings.SAMPLE_DOCS_DIR / filename).resolve()
    if target_path.parent != settings.SAMPLE_DOCS_DIR.resolve() or not target_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo de amostra não encontrado.")

    # Para arquivos válidos em PDF no modo demo, adapta CPF/CNPJ/palavras-chave se o link for de outro titular
    if (
        public_token
        and rule_id
        and filename in {"comprovante_residencia_valido.pdf", "certidao_negativa_valida.pdf"}
    ):
        req = session.exec(
            select(CollectionRequest).where(CollectionRequest.public_token == public_token)
        ).first()
        rule = session.get(RequirementRule, rule_id)
        if req and rule and rule.template_id == req.template_id:
            pdf_bytes = _render_adapted_valid_pdf(req, rule)
            return Response(
                content=pdf_bytes,
                media_type="application/pdf",
                headers={"Content-Disposition": f'inline; filename="{filename}"'},
            )

    media_type = "application/pdf" if target_path.suffix.lower() == ".pdf" else "image/jpeg"
    return FileResponse(path=target_path, media_type=media_type, filename=filename)
