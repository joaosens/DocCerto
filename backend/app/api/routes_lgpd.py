"""Rotas de governança LGPD, política de retenção e expurgo físico de arquivos."""

from __future__ import annotations

import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import AnalystUser, CollectionRequest, LgpdPurgeLog, Tenant, utcnow
from app.modules.auth.security import get_current_analyst
from app.modules.lgpd.purge_service import (
    as_utc,
    compute_request_expiration,
    run_lgpd_purge,
)
from app.schemas.api import (
    LgpdPolicyRead,
    LgpdPolicyUpdate,
    LgpdPurgeExecutionResponse,
    LgpdPurgeLogRead,
)

router = APIRouter(prefix="/api", tags=["LGPD"])


def _log_to_schema(log: LgpdPurgeLog) -> LgpdPurgeLogRead:
    return LgpdPurgeLogRead(
        id=log.id or 0,
        tenant_id=log.tenant_id,
        request_id=log.request_id,
        protocol_code=log.protocol_code,
        rule_id=log.rule_id,
        canonical_filename=log.canonical_filename,
        preserved_sha256=log.preserved_sha256,
        bytes_freed=log.bytes_freed,
        trigger_mode=log.trigger_mode,
        purged_at=log.purged_at,
    )


def _build_policy_read(session: Session, tenant: Tenant) -> LgpdPolicyRead:
    logs = list(
        session.exec(
            select(LgpdPurgeLog)
            .where(LgpdPurgeLog.tenant_id == tenant.id)
            .order_by(LgpdPurgeLog.purged_at.desc(), LgpdPurgeLog.id.desc())
        ).all()
    )
    requests = list(
        session.exec(
            select(CollectionRequest).where(CollectionRequest.tenant_id == tenant.id)
        ).all()
    )

    now = utcnow()
    soon_cutoff = now + datetime.timedelta(days=get_settings().LGPD_EXPIRING_SOON_DAYS)
    active_requests = [r for r in requests if r.files_purged_at is None]
    expiring_soon = 0
    for r in active_requests:
        exp = as_utc(r.expires_at) or compute_request_expiration(r, tenant.lgpd_retention_days)
        if exp <= soon_cutoff:
            expiring_soon += 1

    purged_request_ids = {log.request_id for log in logs}
    for r in requests:
        if r.files_purged_at is not None and r.id is not None:
            purged_request_ids.add(r.id)

    total_bytes_freed = sum(log.bytes_freed for log in logs)
    return LgpdPolicyRead(
        tenant_id=tenant.id or 0,
        tenant_name=tenant.name,
        lgpd_retention_days=tenant.lgpd_retention_days,
        lgpd_auto_purge=tenant.lgpd_auto_purge,
        total_purged_files=len(logs),
        total_purged_requests=len(purged_request_ids),
        total_bytes_freed=total_bytes_freed,
        active_requests_count=len(active_requests),
        expiring_soon_count=expiring_soon,
        purge_logs=[_log_to_schema(log) for log in logs],
    )


@router.get("/lgpd/policy", response_model=LgpdPolicyRead)
def get_lgpd_policy(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> LgpdPolicyRead:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")
    return _build_policy_read(session, tenant)


@router.put("/lgpd/policy", response_model=LgpdPolicyRead)
def update_lgpd_policy(
    payload: LgpdPolicyUpdate,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> LgpdPolicyRead:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")

    tenant.lgpd_retention_days = payload.lgpd_retention_days
    tenant.lgpd_auto_purge = payload.lgpd_auto_purge
    session.add(tenant)

    active_requests = list(
        session.exec(
            select(CollectionRequest).where(
                CollectionRequest.tenant_id == analyst.tenant_id,
                CollectionRequest.files_purged_at.is_(None),
            )
        ).all()
    )
    for req in active_requests:
        req.expires_at = compute_request_expiration(req, payload.lgpd_retention_days)
        session.add(req)

    session.commit()
    session.refresh(tenant)
    return _build_policy_read(session, tenant)


@router.post("/lgpd/purge-expired", response_model=LgpdPurgeExecutionResponse)
def purge_expired_for_tenant(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> LgpdPurgeExecutionResponse:
    summary = run_lgpd_purge(
        session,
        analyst.tenant_id,
        trigger_mode="MANUAL_ANALYST",
    )
    return LgpdPurgeExecutionResponse(
        purged_requests_count=summary.purged_requests_count,
        purged_files_count=summary.purged_files_count,
        bytes_freed=summary.bytes_freed,
        trigger_mode="MANUAL_ANALYST",
        logs=[_log_to_schema(log) for log in summary.logs],
    )


@router.post("/requests/{request_id}/purge-files", response_model=LgpdPurgeExecutionResponse)
def purge_request_files_manually(
    request_id: int,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> LgpdPurgeExecutionResponse:
    req = session.get(CollectionRequest, request_id)
    if req is None or req.tenant_id != analyst.tenant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Solicitação não encontrada.")

    summary = run_lgpd_purge(
        session,
        analyst.tenant_id,
        force_request_id=request_id,
        trigger_mode="MANUAL_ANALYST",
    )
    return LgpdPurgeExecutionResponse(
        purged_requests_count=summary.purged_requests_count,
        purged_files_count=summary.purged_files_count,
        bytes_freed=summary.bytes_freed,
        trigger_mode="MANUAL_ANALYST",
        logs=[_log_to_schema(log) for log in summary.logs],
    )
