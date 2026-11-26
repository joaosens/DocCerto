"""Rotas administrativas do Painel do Escritório isoladas por tenant."""

from __future__ import annotations

import datetime
import json
import re
from io import BytesIO
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import (
    AnalystUser,
    CollectionRequest,
    PlaybookTemplate,
    RequirementRule,
    SubmittedItem,
    Tenant,
    ValidationAttemptLog,
    utcnow,
)
from app.modules.auth.security import get_current_analyst
from app.modules.dossier_packager.exporter import build_dossier_zip
from app.modules.lgpd.purge_service import run_lgpd_purge
from app.modules.pdf_inspector.br_validators import format_tax_id, validate_tax_id
from app.schemas.api import (
    CollectionRequestCreate,
    CollectionRequestDetailRead,
    CollectionRequestListResponse,
    CollectionRequestStatusUpdate,
    CollectionRequestSummaryRead,
    DashboardKPIsRead,
    ItemReviewRequest,
    RequirementRuleRead,
    SubmittedItemWithRuleRead,
    ValidationAttemptLogRead,
    WhatsAppPendingItemRead,
    WhatsAppReminderResponse,
)

router = APIRouter(prefix="/api/requests", tags=["Requests"])

HTTP_422 = getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422)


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


def _build_request_summary(
    session: Session,
    req: CollectionRequest,
    template: PlaybookTemplate,
) -> CollectionRequestSummaryRead:
    rules = list(
        session.exec(
            select(RequirementRule).where(RequirementRule.template_id == req.template_id)
        ).all()
    )
    items = list(
        session.exec(
            select(SubmittedItem).where(SubmittedItem.request_id == req.id)
        ).all()
    )
    validated_count = sum(1 for item in items if item.status == "VALIDATED")
    return CollectionRequestSummaryRead(
        id=req.id or 0,
        protocol_code=req.protocol_code,
        public_token=req.public_token,
        template_id=req.template_id,
        template_name=template.name,
        template_sector=template.sector,
        client_name=req.client_name,
        client_email_or_phone=req.client_email_or_phone,
        target_tax_id=req.target_tax_id,
        target_tax_id_formatted=format_tax_id(req.target_tax_id),
        status=req.status,
        blocked_attempts_count=req.blocked_attempts_count,
        validated_items_count=validated_count,
        total_items_count=len(rules),
        created_at=req.created_at,
        completed_at=req.completed_at,
        expires_at=req.expires_at,
        files_purged_at=req.files_purged_at,
    )


def _build_request_detail(
    session: Session,
    req: CollectionRequest,
    template: PlaybookTemplate,
) -> CollectionRequestDetailRead:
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
    rules_by_id = {rule.id: rule for rule in rules if rule.id is not None}

    item_reads: list[SubmittedItemWithRuleRead] = []
    validated_count = 0
    for rule in rules:
        item = items_by_rule.get(rule.id or -1)
        if item and item.status == "VALIDATED":
            validated_count += 1
        item_reads.append(
            SubmittedItemWithRuleRead(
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
        )

    raw_logs = list(
        session.exec(
            select(ValidationAttemptLog)
            .where(ValidationAttemptLog.request_id == req.id)
            .order_by(ValidationAttemptLog.attempted_at.desc(), ValidationAttemptLog.id.desc())
        ).all()
    )
    log_reads: list[ValidationAttemptLogRead] = []
    for log in raw_logs:
        rule = rules_by_id.get(log.rule_id)
        try:
            metrics = json.loads(log.measured_metrics_json or "{}")
        except Exception:
            metrics = {}
        log_reads.append(
            ValidationAttemptLogRead(
                id=log.id or 0,
                request_id=log.request_id,
                rule_id=log.rule_id,
                rule_code=rule.code if rule else "DOC",
                rule_title=rule.title if rule else "Documento",
                attempted_filename=log.attempted_filename,
                passed=log.passed,
                rejection_code=log.rejection_code,
                rejection_reason_ptbr=log.rejection_reason_ptbr,
                measured_metrics=metrics,
                attempted_at=log.attempted_at,
            )
        )

    return CollectionRequestDetailRead(
        id=req.id or 0,
        protocol_code=req.protocol_code,
        public_token=req.public_token,
        template_id=req.template_id,
        template_name=template.name,
        template_sector=template.sector,
        template_description=template.description,
        client_name=req.client_name,
        client_email_or_phone=req.client_email_or_phone,
        target_tax_id=req.target_tax_id,
        target_tax_id_formatted=format_tax_id(req.target_tax_id),
        status=req.status,
        blocked_attempts_count=req.blocked_attempts_count,
        validated_items_count=validated_count,
        total_items_count=len(rules),
        created_at=req.created_at,
        completed_at=req.completed_at,
        expires_at=req.expires_at,
        files_purged_at=req.files_purged_at,
        items=item_reads,
        validation_logs=log_reads,
    )


def _get_tenant_request_or_404(
    session: Session,
    request_id: int,
    tenant_id: int,
) -> CollectionRequest:
    req = session.get(CollectionRequest, request_id)
    if req is None or req.tenant_id != tenant_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitação não encontrada.",
        )
    return req


def _extract_br_whatsapp_digits(contact: str) -> str | None:
    """Extrai telefone brasileiro (10-11 dígitos -> prefixo 55) para link wa.me."""
    # Divide por separadores comuns para não misturar números em strings compostas
    for segment in re.split(r"[|;/,]", contact or ""):
        digits = "".join(ch for ch in segment if ch.isdigit())
        if len(digits) in {10, 11}:
            return f"55{digits}"
        if len(digits) in {12, 13} and digits.startswith("55"):
            return digits
    digits = "".join(ch for ch in (contact or "") if ch.isdigit())
    if len(digits) in {10, 11}:
        return f"55{digits}"
    if len(digits) in {12, 13} and digits.startswith("55"):
        return digits
    return None


@router.get("", response_model=CollectionRequestListResponse)
def list_requests(
    status_filter: str | None = Query(default=None, alias="status"),
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CollectionRequestListResponse:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant and tenant.lgpd_auto_purge:
        run_lgpd_purge(session, analyst.tenant_id, trigger_mode="AUTO_POLICY")

    all_requests = list(
        session.exec(
            select(CollectionRequest)
            .where(CollectionRequest.tenant_id == analyst.tenant_id)
            .order_by(CollectionRequest.id.desc())
        ).all()
    )
    templates_map = {
        tpl.id: tpl
        for tpl in session.exec(
            select(PlaybookTemplate).where(PlaybookTemplate.tenant_id == analyst.tenant_id)
        ).all()
        if tpl.id is not None
    }

    ready_count = sum(1 for r in all_requests if r.status == "READY_FOR_REVIEW")
    pending_count = sum(1 for r in all_requests if r.status == "PENDING_CLIENT")
    assisted_count = sum(1 for r in all_requests if r.status == "PENDING_ASSISTED_REVIEW")
    archived_count = sum(1 for r in all_requests if r.status == "COMPLETED_ARCHIVED")
    total_blocked = sum(r.blocked_attempts_count for r in all_requests)

    filtered = (
        [r for r in all_requests if r.status == status_filter]
        if status_filter
        else all_requests
    )

    summaries = [
        _build_request_summary(
            session,
            req,
            templates_map.get(req.template_id)
            or PlaybookTemplate(
                id=req.template_id,
                tenant_id=analyst.tenant_id,
                slug="custom",
                name="Checklist",
                sector="CONTABIL",
            ),
        )
        for req in filtered
    ]

    return CollectionRequestListResponse(
        kpis=DashboardKPIsRead(
            ready_for_review_count=ready_count,
            pending_client_count=pending_count,
            pending_assisted_review_count=assisted_count,
            completed_archived_count=archived_count,
            total_blocked_attempts=total_blocked,
            saved_minutes_estimate=total_blocked * get_settings().SAVED_MINUTES_PER_BLOCKED_ATTEMPT,
        ),
        items=summaries,
    )


@router.post("", response_model=CollectionRequestSummaryRead, status_code=status.HTTP_201_CREATED)
def create_request(
    payload: CollectionRequestCreate,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CollectionRequestSummaryRead:
    is_valid, normalized_digits, _ = validate_tax_id(payload.target_tax_id)
    if not is_valid:
        raise HTTPException(
            status_code=HTTP_422,
            detail="CPF ou CNPJ inválido segundo o dígito verificador Módulo-11.",
        )

    template = session.get(PlaybookTemplate, payload.template_id)
    if template is None or template.tenant_id != analyst.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template de checklist não encontrado.",
        )

    rules = list(
        session.exec(
            select(RequirementRule)
            .where(RequirementRule.template_id == template.id)
            .order_by(RequirementRule.sort_order, RequirementRule.id)
        ).all()
    )
    if not rules:
        raise HTTPException(
            status_code=HTTP_422,
            detail="O template selecionado não possui regras configuradas.",
        )

    existing_protocols = session.exec(
        select(CollectionRequest.protocol_code).where(
            CollectionRequest.tenant_id == analyst.tenant_id
        )
    ).all()
    year = datetime.date.today().year
    max_seq = 0
    prefix = f"COL-{year}-"
    for proto in existing_protocols:
        if isinstance(proto, str) and proto.startswith(prefix):
            tail = proto[len(prefix) :]
            if tail.isdigit():
                max_seq = max(max_seq, int(tail))
    protocol_code = f"{prefix}{max_seq + 1:04d}"

    tenant = session.get(Tenant, analyst.tenant_id)
    retention_days = tenant.lgpd_retention_days if tenant else get_settings().DEFAULT_LGPD_RETENTION_DAYS
    now = utcnow()

    req = CollectionRequest(
        tenant_id=analyst.tenant_id,
        protocol_code=protocol_code,
        template_id=template.id or 0,
        client_name=payload.client_name.strip(),
        client_email_or_phone=payload.client_email_or_phone.strip(),
        target_tax_id=normalized_digits,
        status="PENDING_CLIENT",
        blocked_attempts_count=0,
        created_at=now,
        expires_at=now + datetime.timedelta(days=retention_days),
    )
    session.add(req)
    session.commit()
    session.refresh(req)

    for rule in rules:
        session.add(SubmittedItem(request_id=req.id or 0, rule_id=rule.id or 0, status="MISSING"))
    session.commit()

    return _build_request_summary(session, req, template)


@router.get("/{request_id}", response_model=CollectionRequestDetailRead)
def get_request_detail(
    request_id: int,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CollectionRequestDetailRead:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)

    template = session.get(PlaybookTemplate, req.template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template associado não encontrado.")

    return _build_request_detail(session, req, template)


@router.patch("/{request_id}/status", response_model=CollectionRequestSummaryRead)
def update_request_status(
    request_id: int,
    payload: CollectionRequestStatusUpdate,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CollectionRequestSummaryRead:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)

    template = session.get(PlaybookTemplate, req.template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template associado não encontrado.")

    req.status = payload.status
    if payload.status in {"READY_FOR_REVIEW", "COMPLETED_ARCHIVED"} and req.completed_at is None:
        req.completed_at = utcnow()
    elif payload.status == "PENDING_CLIENT":
        req.completed_at = None

    session.add(req)
    session.commit()
    session.refresh(req)
    return _build_request_summary(session, req, template)


@router.post("/{request_id}/items/{rule_id}/review", response_model=CollectionRequestDetailRead)
def review_submitted_item(
    request_id: int,
    rule_id: int,
    payload: ItemReviewRequest,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CollectionRequestDetailRead:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)

    template = session.get(PlaybookTemplate, req.template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template associado não encontrado.")

    rule = session.get(RequirementRule, rule_id)
    if rule is None or rule.template_id != req.template_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regra não encontrada nesta solicitação.")

    item = session.exec(
        select(SubmittedItem).where(
            SubmittedItem.request_id == req.id,
            SubmittedItem.rule_id == rule_id,
        )
    ).first()
    if item is None or item.status == "MISSING":
        raise HTTPException(
            status_code=HTTP_422,
            detail="Não há arquivo enviado para revisar neste item.",
        )

    now = utcnow()
    old_filename = item.original_filename or item.canonical_filename or f"{rule.code}.pdf"

    if payload.action == "APPROVE":
        notes = (payload.reason_ptbr or "PDF escaneado aprovado pelo analista em revisão assistida.").strip()[:600]
        item.status = "VALIDATED"
        item.validated_at = now
        item.review_notes = notes
        session.add(item)

        session.add(
            ValidationAttemptLog(
                request_id=req.id or 0,
                rule_id=rule.id or 0,
                attempted_filename=old_filename[:255],
                passed=True,
                rejection_code="ANALYST_APPROVED_SCAN",
                rejection_reason_ptbr=notes,
                measured_metrics_json=json.dumps(
                    {
                        "reviewed_by": analyst.email,
                        "action": "APPROVE",
                        "sharpness_score": item.sharpness_score,
                    }
                ),
                attempted_at=now,
            )
        )
        session.commit()

        all_rules = list(
            session.exec(select(RequirementRule).where(RequirementRule.template_id == req.template_id)).all()
        )
        all_items = list(
            session.exec(select(SubmittedItem).where(SubmittedItem.request_id == req.id)).all()
        )
        status_by_rule = {sub.rule_id: sub.status for sub in all_items}
        all_validated = all(status_by_rule.get(r.id) == "VALIDATED" for r in all_rules)
        all_submitted = all(
            status_by_rule.get(r.id) in {"VALIDATED", "PENDING_ASSISTED_REVIEW"}
            for r in all_rules
        )
        any_assisted = any(
            status_by_rule.get(r.id) == "PENDING_ASSISTED_REVIEW"
            for r in all_rules
        )

        if all_validated:
            req.status = "READY_FOR_REVIEW"
            if req.completed_at is None:
                req.completed_at = now
            tenant = session.get(Tenant, analyst.tenant_id)
            retention_days = tenant.lgpd_retention_days if tenant else get_settings().DEFAULT_LGPD_RETENTION_DAYS
            req.expires_at = req.completed_at + datetime.timedelta(days=retention_days)
        elif all_submitted and any_assisted:
            req.status = "PENDING_ASSISTED_REVIEW"
        else:
            req.status = "PENDING_CLIENT"

        session.add(req)
        session.commit()
        session.refresh(req)
    else:
        reason = (
            payload.reason_ptbr
            or "PDF escaneado recusado na revisão do analista (dados ilegíveis ou divergentes). Envie novamente."
        ).strip()[:600]

        if item.stored_path:
            Path(item.stored_path).unlink(missing_ok=True)

        item.status = "MISSING"
        item.original_filename = None
        item.canonical_filename = None
        item.stored_path = None
        item.mime_type = None
        item.size_bytes = None
        item.file_sha256 = None
        item.sharpness_score = None
        item.brightness_score = None
        item.page_count = 0
        item.detected_tax_id = None
        item.detected_doc_date = None
        item.validated_at = None
        item.purged_at = None
        item.review_notes = reason
        session.add(item)

        req.blocked_attempts_count += 1
        req.status = "PENDING_CLIENT"
        req.completed_at = None
        session.add(req)

        session.add(
            ValidationAttemptLog(
                request_id=req.id or 0,
                rule_id=rule.id or 0,
                attempted_filename=old_filename[:255],
                passed=False,
                rejection_code="ANALYST_REJECTED_SCAN",
                rejection_reason_ptbr=reason,
                measured_metrics_json=json.dumps(
                    {"reviewed_by": analyst.email, "action": "REJECT"}
                ),
                attempted_at=now,
            )
        )
        session.commit()
        session.refresh(req)

    return _build_request_detail(session, req, template)


@router.get("/{request_id}/whatsapp-reminder", response_model=WhatsAppReminderResponse)
def get_whatsapp_reminder(
    request_id: int,
    request_http: Request,
    portal_base_url: str | None = Query(default=None),
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> WhatsAppReminderResponse:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)
    tenant = session.get(Tenant, analyst.tenant_id)
    template = session.get(PlaybookTemplate, req.template_id)

    settings = get_settings()
    base_url = (
        portal_base_url
        or request_http.headers.get("origin")
        or settings.frontend_url
    ).rstrip("/")
    public_portal_url = f"{base_url}/c/{req.public_token}"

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
    rejected_logs = list(
        session.exec(
            select(ValidationAttemptLog)
            .where(
                ValidationAttemptLog.request_id == req.id,
                ValidationAttemptLog.passed.is_(False),
            )
            .order_by(ValidationAttemptLog.attempted_at.desc(), ValidationAttemptLog.id.desc())
        ).all()
    )
    latest_reject_by_rule: dict[int, ValidationAttemptLog] = {}
    for log in rejected_logs:
        if log.rule_id not in latest_reject_by_rule:
            latest_reject_by_rule[log.rule_id] = log

    pending_items: list[WhatsAppPendingItemRead] = []
    rejected_summary: list[str] = []

    for rule in rules:
        rid = rule.id or 0
        item = items_by_rule.get(rid)
        item_status = item.status if item else "MISSING"
        latest_rej = latest_reject_by_rule.get(rid)

        if item_status in {"MISSING", "PENDING_ASSISTED_REVIEW"}:
            pending_items.append(
                WhatsAppPendingItemRead(
                    rule_id=rid,
                    rule_code=rule.code,
                    rule_title=rule.title,
                    status=item_status,
                    latest_rejection_code=latest_rej.rejection_code if latest_rej else None,
                    latest_rejection_reason_ptbr=latest_rej.rejection_reason_ptbr if latest_rej else None,
                    latest_attempted_filename=latest_rej.attempted_filename if latest_rej else None,
                )
            )
            if latest_rej is not None:
                rejected_summary.append(
                    f"{rule.title}: {latest_rej.attempted_filename} ({latest_rej.rejection_code}) - {latest_rej.rejection_reason_ptbr}"
                )

    office_name = tenant.name if tenant else "nosso escritório"
    template_name = template.name if template else "Checklist"
    first_name = (req.client_name or "").strip().split()[0] if req.client_name else "Cliente"

    lines = [
        f"Olá, {first_name}! Aqui é da {office_name}.",
        f"Sobre o seu dossiê \"{template_name}\" (Protocolo {req.protocol_code}):",
    ]
    if pending_items:
        lines.append("")
        lines.append("Itens pendentes para finalizar:")
        for p in pending_items:
            if p.status == "PENDING_ASSISTED_REVIEW":
                lines.append(f"• {p.rule_title} — em revisão pelo analista (enviado em PDF escaneado)")
            elif p.latest_rejection_reason_ptbr:
                lines.append(
                    f"• {p.rule_title} — pendente (último envio recusado: {p.latest_rejection_reason_ptbr})"
                )
            else:
                lines.append(f"• {p.rule_title} — aguardando envio")
    else:
        lines.append("Todos os documentos obrigatórios já foram validados!")

    lines.append("")
    lines.append(f"Envie diretamente pelo link seguro (sem senha): {public_portal_url}")
    message_ptbr = "\n".join(lines)

    phone_digits = _extract_br_whatsapp_digits(req.client_email_or_phone)
    if phone_digits:
        whatsapp_url = f"https://wa.me/{phone_digits}?text={quote(message_ptbr)}"
    else:
        whatsapp_url = f"https://wa.me/?text={quote(message_ptbr)}"

    return WhatsAppReminderResponse(
        message_ptbr=message_ptbr,
        whatsapp_url=whatsapp_url,
        pending_items=pending_items,
        rejected_attempts_summary=rejected_summary,
        public_portal_url=public_portal_url,
    )


@router.get("/{request_id}/items/{rule_id}/file")
def preview_submitted_item_file(
    request_id: int,
    rule_id: int,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> FileResponse:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)

    item = session.exec(
        select(SubmittedItem).where(
            SubmittedItem.request_id == req.id,
            SubmittedItem.rule_id == rule_id,
        )
    ).first()
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo validado não encontrado.")

    if item.purged_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Arquivo físico expurgado conforme política LGPD (SHA-256 preservado para auditoria).",
        )

    if item.status not in {"VALIDATED", "PENDING_ASSISTED_REVIEW"} or not item.stored_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo validado não encontrado.")

    file_path = Path(item.stored_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Arquivo físico ausente no storage.")

    return FileResponse(
        path=file_path,
        media_type=item.mime_type or "application/octet-stream",
        filename=item.canonical_filename or file_path.name,
        headers={"Content-Disposition": f'inline; filename="{item.canonical_filename or file_path.name}"'},
    )


@router.get("/{request_id}/export-zip")
def export_dossier_zip(
    request_id: int,
    enforce_paywall: bool = Query(default=False),
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> StreamingResponse:
    req = _get_tenant_request_or_404(session, request_id, analyst.tenant_id)
    tenant = session.get(Tenant, analyst.tenant_id)
    if (enforce_paywall or (tenant and tenant.plan_status == "LOCKED")) and (
        tenant is None or tenant.plan_status != "ACTIVE_PRO"
    ):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Assinatura/pagamento pendente. Ative o Plano Pro via Pix ou Cartão (Mercado Pago) para liberar o download do Dossiê .ZIP e Certificado SHA-256.",
        )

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
    logs = list(
        session.exec(
            select(ValidationAttemptLog)
            .where(ValidationAttemptLog.request_id == req.id)
            .order_by(ValidationAttemptLog.attempted_at.desc())
        ).all()
    )

    rules_and_items = [(rule, items_by_rule.get(rule.id or -1)) for rule in rules]
    zip_bytes = build_dossier_zip(req, template, rules_and_items, logs)

    zip_filename = f"DOSSIE_{req.protocol_code}.zip"
    return StreamingResponse(
        BytesIO(zip_bytes),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{zip_filename}"'},
    )
