"""Entidades SQLModel do DocCerto com isolamento multi-tenant e governança LGPD."""

from __future__ import annotations

import datetime
import uuid

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel


def utcnow() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


class Tenant(SQLModel, table=True):
    __tablename__ = "tenants"

    id: int | None = Field(default=None, primary_key=True)
    slug: str = Field(index=True, unique=True, max_length=120)
    name: str = Field(max_length=160)
    cnpj: str = Field(max_length=20)
    lgpd_retention_days: int = Field(default=30)
    lgpd_auto_purge: bool = Field(default=True)
    plan_status: str = Field(default="TRIAL", max_length=32)
    plan_price_cents: int = Field(default=9700)
    payment_provider: str | None = Field(default=None, max_length=32)
    external_charge_id: str | None = Field(default=None, max_length=96)
    pix_copy_paste: str | None = Field(default=None, max_length=512)
    pix_qr_base64: str | None = Field(default=None)
    unlocked_at: datetime.datetime | None = Field(default=None)
    created_at: datetime.datetime = Field(default_factory=utcnow)


class AnalystUser(SQLModel, table=True):
    __tablename__ = "analyst_users"

    id: int | None = Field(default=None, primary_key=True)
    tenant_id: int = Field(foreign_key="tenants.id", index=True)
    email: str = Field(index=True, unique=True, max_length=160)
    full_name: str = Field(max_length=160)
    password_hash: str = Field(max_length=255)
    role: str = Field(default="ADMIN", max_length=40)
    is_active: bool = Field(default=True)
    created_at: datetime.datetime = Field(default_factory=utcnow)


class PlaybookTemplate(SQLModel, table=True):
    __tablename__ = "playbook_templates"
    __table_args__ = (
        UniqueConstraint("tenant_id", "slug", name="uq_template_tenant_slug"),
    )

    id: int | None = Field(default=None, primary_key=True)
    tenant_id: int = Field(default=1, foreign_key="tenants.id", index=True)
    slug: str = Field(index=True, max_length=120)
    name: str = Field(max_length=160)
    sector: str = Field(max_length=40, index=True)
    description: str = Field(default="", max_length=500)
    is_active: bool = Field(default=True)


class RequirementRule(SQLModel, table=True):
    __tablename__ = "requirement_rules"

    id: int | None = Field(default=None, primary_key=True)
    template_id: int = Field(foreign_key="playbook_templates.id", index=True)
    code: str = Field(max_length=80)
    title: str = Field(max_length=160)
    instructions: str = Field(max_length=500)
    sort_order: int = Field(default=1)
    allowed_formats: str = Field(default="PDF_OR_IMAGE", max_length=30)
    min_pages: int = Field(default=1)
    max_pages: int = Field(default=10)
    min_sharpness_score: int = Field(default=85)
    must_match_target_tax_id: bool = Field(default=False)
    required_keywords_csv: str | None = Field(default=None, max_length=500)
    max_age_days: int | None = Field(default=None)
    allow_scanned_pdf_assisted_review: bool = Field(default=True)


class CollectionRequest(SQLModel, table=True):
    __tablename__ = "collection_requests"
    __table_args__ = (
        UniqueConstraint("tenant_id", "protocol_code", name="uq_request_tenant_protocol"),
    )

    id: int | None = Field(default=None, primary_key=True)
    tenant_id: int = Field(default=1, foreign_key="tenants.id", index=True)
    protocol_code: str = Field(index=True, max_length=32)
    public_token: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        index=True,
        unique=True,
        max_length=64,
    )
    template_id: int = Field(foreign_key="playbook_templates.id", index=True)
    client_name: str = Field(max_length=160)
    client_email_or_phone: str = Field(max_length=160)
    target_tax_id: str = Field(max_length=20, index=True)
    status: str = Field(default="PENDING_CLIENT", max_length=40, index=True)
    blocked_attempts_count: int = Field(default=0)
    created_at: datetime.datetime = Field(default_factory=utcnow)
    completed_at: datetime.datetime | None = Field(default=None)
    expires_at: datetime.datetime | None = Field(default=None)
    files_purged_at: datetime.datetime | None = Field(default=None)


class SubmittedItem(SQLModel, table=True):
    __tablename__ = "submitted_items"
    __table_args__ = (
        UniqueConstraint("request_id", "rule_id", name="uq_submitted_request_rule"),
    )

    id: int | None = Field(default=None, primary_key=True)
    request_id: int = Field(foreign_key="collection_requests.id", index=True)
    rule_id: int = Field(foreign_key="requirement_rules.id", index=True)
    status: str = Field(default="MISSING", max_length=30)
    original_filename: str | None = Field(default=None, max_length=255)
    canonical_filename: str | None = Field(default=None, max_length=255)
    stored_path: str | None = Field(default=None, max_length=500)
    mime_type: str | None = Field(default=None, max_length=100)
    size_bytes: int | None = Field(default=None)
    file_sha256: str | None = Field(default=None, max_length=64)
    sharpness_score: int | None = Field(default=None)
    brightness_score: int | None = Field(default=None)
    page_count: int = Field(default=0)
    detected_tax_id: str | None = Field(default=None, max_length=20)
    detected_doc_date: str | None = Field(default=None, max_length=20)
    validated_at: datetime.datetime | None = Field(default=None)
    purged_at: datetime.datetime | None = Field(default=None)
    review_notes: str | None = Field(default=None, max_length=600)


class ValidationAttemptLog(SQLModel, table=True):
    __tablename__ = "validation_attempt_logs"

    id: int | None = Field(default=None, primary_key=True)
    request_id: int = Field(foreign_key="collection_requests.id", index=True)
    rule_id: int = Field(foreign_key="requirement_rules.id", index=True)
    attempted_filename: str = Field(max_length=255)
    passed: bool = Field(default=False)
    rejection_code: str = Field(max_length=60)
    rejection_reason_ptbr: str = Field(max_length=600)
    measured_metrics_json: str = Field(default="{}")
    attempted_at: datetime.datetime = Field(default_factory=utcnow, index=True)


class LgpdPurgeLog(SQLModel, table=True):
    __tablename__ = "lgpd_purge_logs"

    id: int | None = Field(default=None, primary_key=True)
    tenant_id: int = Field(foreign_key="tenants.id", index=True)
    request_id: int = Field(foreign_key="collection_requests.id", index=True)
    protocol_code: str = Field(max_length=32)
    rule_id: int = Field(index=True)
    canonical_filename: str = Field(max_length=255)
    preserved_sha256: str = Field(max_length=64)
    bytes_freed: int = Field(default=0)
    trigger_mode: str = Field(default="AUTO_POLICY", max_length=30)
    purged_at: datetime.datetime = Field(default_factory=utcnow, index=True)
