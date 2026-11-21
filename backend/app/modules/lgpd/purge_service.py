"""Serviço determinístico de expurgo LGPD com preservação integral de hashes SHA-256."""

from __future__ import annotations

import datetime
from dataclasses import dataclass
from pathlib import Path

from sqlmodel import Session, select

from app.models.entities import (
    CollectionRequest,
    LgpdPurgeLog,
    SubmittedItem,
    Tenant,
    utcnow,
)


def as_utc(dt: datetime.datetime | None) -> datetime.datetime | None:
    """Normaliza datetimes naive (SQLite) e aware para UTC para comparação segura."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=datetime.timezone.utc)
    return dt.astimezone(datetime.timezone.utc)


def compute_request_expiration(
    req: CollectionRequest,
    retention_days: int,
) -> datetime.datetime:
    base_dt = as_utc(req.completed_at or req.created_at) or utcnow()
    return base_dt + datetime.timedelta(days=max(1, int(retention_days)))


@dataclass(slots=True)
class PurgeSummary:
    purged_requests_count: int
    purged_files_count: int
    bytes_freed: int
    logs: list[LgpdPurgeLog]


def run_lgpd_purge(
    session: Session,
    tenant_id: int,
    *,
    now: datetime.datetime | None = None,
    force_request_id: int | None = None,
    trigger_mode: str = "AUTO_POLICY",
) -> PurgeSummary:
    """Executa expurgo físico de binários vencidos (ou solicitados) preservando SHA-256 e métricas."""
    tenant = session.get(Tenant, tenant_id)
    if tenant is None:
        return PurgeSummary(purged_requests_count=0, purged_files_count=0, bytes_freed=0, logs=[])

    ref_now = as_utc(now) or utcnow()

    stmt = select(CollectionRequest).where(
        CollectionRequest.tenant_id == tenant_id,
        CollectionRequest.files_purged_at.is_(None),
    )
    if force_request_id is not None:
        stmt = stmt.where(CollectionRequest.id == force_request_id)

    candidates = list(session.exec(stmt).all())
    purged_requests = 0
    purged_files = 0
    total_bytes_freed = 0
    created_logs: list[LgpdPurgeLog] = []

    for req in candidates:
        expiration = as_utc(req.expires_at) or compute_request_expiration(
            req, tenant.lgpd_retention_days
        )
        if force_request_id is None and ref_now < expiration:
            continue

        items = list(
            session.exec(
                select(SubmittedItem).where(SubmittedItem.request_id == req.id)
            ).all()
        )
        parent_dirs: set[Path] = set()
        request_had_items = False

        for item in items:
            if not item.stored_path:
                continue

            request_had_items = True
            disk_path = Path(item.stored_path)
            parent_dirs.add(disk_path.parent)

            if disk_path.exists() and disk_path.is_file():
                freed = disk_path.stat().st_size
                disk_path.unlink(missing_ok=True)
            else:
                freed = int(item.size_bytes or 0)

            item.stored_path = None
            item.purged_at = ref_now
            session.add(item)

            log = LgpdPurgeLog(
                tenant_id=tenant_id,
                request_id=req.id or 0,
                protocol_code=req.protocol_code,
                rule_id=item.rule_id,
                canonical_filename=item.canonical_filename or item.original_filename or f"rule_{item.rule_id}",
                preserved_sha256=item.file_sha256 or "",
                bytes_freed=freed,
                trigger_mode=trigger_mode,
                purged_at=ref_now,
            )
            session.add(log)
            created_logs.append(log)
            purged_files += 1
            total_bytes_freed += freed

        for proto_dir in parent_dirs:
            try:
                if proto_dir.exists() and proto_dir.is_dir() and not any(proto_dir.iterdir()):
                    proto_dir.rmdir()
            except OSError:
                pass

        if request_had_items or force_request_id is not None or ref_now >= expiration:
            req.files_purged_at = ref_now
            if req.expires_at is None:
                req.expires_at = expiration
            session.add(req)
            purged_requests += 1

    if purged_requests > 0 or purged_files > 0:
        session.commit()
        for log in created_logs:
            session.refresh(log)

    return PurgeSummary(
        purged_requests_count=purged_requests,
        purged_files_count=purged_files,
        bytes_freed=total_bytes_freed,
        logs=created_logs,
    )
