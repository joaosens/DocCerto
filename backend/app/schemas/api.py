"""Contratos Pydantic v2 da API REST do DocCerto."""

from __future__ import annotations

import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

AllowedFormat = Literal["IMAGE_ONLY", "PDF_ONLY", "PDF_OR_IMAGE"]
TemplateSector = Literal["CONTABIL", "IMOBILIARIO", "RH_ADMISSAO", "DESPACHANTE"]
RequestStatus = Literal[
    "PENDING_CLIENT",
    "PENDING_ASSISTED_REVIEW",
    "READY_FOR_REVIEW",
    "COMPLETED_ARCHIVED",
]


class TenantRead(BaseModel):
    id: int
    slug: str
    name: str
    cnpj: str
    lgpd_retention_days: int
    lgpd_auto_purge: bool
    plan_status: str = "TRIAL"
    plan_price_cents: int = 9700
    is_unlocked: bool = False


class PaymentStatusRead(BaseModel):
    tenant_id: int
    tenant_name: str
    plan_status: str
    is_unlocked: bool
    plan_price_cents: int
    payment_provider: str | None = None
    external_charge_id: str | None = None
    pix_copy_paste: str | None = None
    pix_qr_base64: str | None = None
    unlocked_at: datetime.datetime | None = None


class CheckoutPixRequest(BaseModel):
    payer_email: str | None = Field(default=None, max_length=200)


class CheckoutPixResponse(BaseModel):
    tenant_id: int
    plan_status: str
    payment_provider: str
    external_charge_id: str
    amount_cents: int
    pix_copy_paste: str
    pix_qr_base64: str | None = None


class CheckoutCardRequest(BaseModel):
    payer_email: str | None = Field(default=None, max_length=200)


class CheckoutCardResponse(BaseModel):
    tenant_id: int
    plan_status: str
    payment_provider: str
    preference_id: str
    amount_cents: int
    checkout_url: str


class WebhookAckResponse(BaseModel):
    received: bool
    payment_status: str
    tenant_id: int | None = None


class AnalystUserRead(BaseModel):
    id: int
    tenant_id: int
    email: str
    full_name: str
    role: str


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=160)


class SignupRequest(BaseModel):
    company_name: str = Field(min_length=2, max_length=160)
    cnpj: str = Field(min_length=11, max_length=20)
    sector: TemplateSector = "RH_ADMISSAO"
    full_name: str = Field(min_length=2, max_length=160)
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=6, max_length=160)


class DemoLoginRequest(BaseModel):
    tenant_slug: str = Field(default="exata-contabil", max_length=120)


class AuthMeResponse(BaseModel):
    user: AnalystUserRead
    tenant: TenantRead


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in_seconds: int
    user: AnalystUserRead
    tenant: TenantRead


class RequirementRuleRead(BaseModel):
    id: int
    template_id: int
    code: str
    title: str
    instructions: str
    sort_order: int
    allowed_formats: str
    min_pages: int
    max_pages: int
    min_sharpness_score: int
    must_match_target_tax_id: bool
    required_keywords_csv: str | None
    max_age_days: int | None
    allow_scanned_pdf_assisted_review: bool = True


class RequirementRuleCreate(BaseModel):
    code: str = Field(min_length=2, max_length=80)
    title: str = Field(min_length=3, max_length=160)
    instructions: str = Field(min_length=5, max_length=500)
    sort_order: int = Field(default=1, ge=1)
    allowed_formats: AllowedFormat = "PDF_OR_IMAGE"
    min_pages: int = Field(default=1, ge=1, le=200)
    max_pages: int = Field(default=10, ge=1, le=200)
    min_sharpness_score: int = Field(default=85, ge=10, le=2000)
    must_match_target_tax_id: bool = False
    required_keywords_csv: str | None = None
    max_age_days: int | None = Field(default=None, ge=1, le=3650)
    allow_scanned_pdf_assisted_review: bool = True


class PlaybookTemplateRead(BaseModel):
    id: int
    slug: str
    name: str
    sector: str
    description: str
    is_active: bool
    rules: list[RequirementRuleRead]


class PlaybookTemplateCreate(BaseModel):
    name: str = Field(min_length=3, max_length=160)
    sector: TemplateSector
    description: str = Field(default="", max_length=500)
    rules: list[RequirementRuleCreate] = Field(min_length=1)


class CollectionRequestCreate(BaseModel):
    template_id: int
    client_name: str = Field(min_length=2, max_length=160)
    client_email_or_phone: str = Field(min_length=3, max_length=160)
    target_tax_id: str = Field(min_length=11, max_length=20)


class CollectionRequestStatusUpdate(BaseModel):
    status: RequestStatus


class ItemReviewRequest(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    reason_ptbr: str | None = Field(default=None, max_length=500)


class SubmittedItemWithRuleRead(BaseModel):
    rule: RequirementRuleRead
    status: str
    original_filename: str | None
    canonical_filename: str | None
    mime_type: str | None
    size_bytes: int | None
    file_sha256: str | None
    sharpness_score: int | None
    brightness_score: int | None
    page_count: int
    detected_tax_id: str | None
    detected_doc_date: str | None
    validated_at: datetime.datetime | None
    purged_at: datetime.datetime | None = None
    review_notes: str | None = None


class ValidationAttemptLogRead(BaseModel):
    id: int
    request_id: int
    rule_id: int
    rule_code: str
    rule_title: str
    attempted_filename: str
    passed: bool
    rejection_code: str
    rejection_reason_ptbr: str
    measured_metrics: dict[str, Any]
    attempted_at: datetime.datetime


class DashboardKPIsRead(BaseModel):
    ready_for_review_count: int
    pending_client_count: int
    pending_assisted_review_count: int = 0
    completed_archived_count: int
    total_blocked_attempts: int
    saved_minutes_estimate: int


class CollectionRequestSummaryRead(BaseModel):
    id: int
    protocol_code: str
    public_token: str
    template_id: int
    template_name: str
    template_sector: str
    client_name: str
    client_email_or_phone: str
    target_tax_id: str
    target_tax_id_formatted: str
    status: str
    blocked_attempts_count: int
    validated_items_count: int
    total_items_count: int
    created_at: datetime.datetime
    completed_at: datetime.datetime | None
    expires_at: datetime.datetime | None = None
    files_purged_at: datetime.datetime | None = None


class CollectionRequestListResponse(BaseModel):
    kpis: DashboardKPIsRead
    items: list[CollectionRequestSummaryRead]


class CollectionRequestDetailRead(CollectionRequestSummaryRead):
    template_description: str
    items: list[SubmittedItemWithRuleRead]
    validation_logs: list[ValidationAttemptLogRead]


class WhatsAppPendingItemRead(BaseModel):
    rule_id: int
    rule_code: str
    rule_title: str
    status: str
    latest_rejection_code: str | None = None
    latest_rejection_reason_ptbr: str | None = None
    latest_attempted_filename: str | None = None


class WhatsAppReminderResponse(BaseModel):
    message_ptbr: str
    whatsapp_url: str
    pending_items: list[WhatsAppPendingItemRead]
    rejected_attempts_summary: list[str]
    public_portal_url: str


class LgpdPurgeLogRead(BaseModel):
    id: int
    tenant_id: int
    request_id: int
    protocol_code: str
    rule_id: int
    canonical_filename: str
    preserved_sha256: str
    bytes_freed: int
    trigger_mode: str
    purged_at: datetime.datetime


class LgpdPolicyUpdate(BaseModel):
    lgpd_retention_days: int = Field(ge=1, le=3650)
    lgpd_auto_purge: bool


class LgpdPolicyRead(BaseModel):
    tenant_id: int
    tenant_name: str
    lgpd_retention_days: int
    lgpd_auto_purge: bool
    total_purged_files: int
    total_purged_requests: int
    total_bytes_freed: int
    active_requests_count: int
    expiring_soon_count: int
    purge_logs: list[LgpdPurgeLogRead]


class LgpdPurgeExecutionResponse(BaseModel):
    purged_requests_count: int
    purged_files_count: int
    bytes_freed: int
    trigger_mode: str
    logs: list[LgpdPurgeLogRead]


class PublicPortalRuleItemRead(BaseModel):
    rule: RequirementRuleRead
    status: str
    original_filename: str | None
    canonical_filename: str | None
    mime_type: str | None
    size_bytes: int | None
    file_sha256: str | None
    sharpness_score: int | None
    brightness_score: int | None
    page_count: int
    detected_tax_id: str | None
    detected_doc_date: str | None
    validated_at: datetime.datetime | None
    purged_at: datetime.datetime | None = None
    review_notes: str | None = None


class PublicPortalChecklistRead(BaseModel):
    protocol_code: str
    public_token: str
    client_name: str
    target_tax_id_masked: str
    target_tax_id_type: str
    template_name: str
    template_sector: str
    template_description: str
    status: str
    blocked_attempts_count: int
    validated_items_count: int
    assisted_review_items_count: int = 0
    total_items_count: int
    items: list[PublicPortalRuleItemRead]


class UploadAcceptedResponse(BaseModel):
    passed: Literal[True] = True
    requires_assisted_review: bool = False
    rejection_code: str = "OK"
    message_ptbr: str
    metrics: dict[str, Any]
    item: PublicPortalRuleItemRead
    request_completed: bool
    request_status: str


class UploadRejectedResponse(BaseModel):
    passed: Literal[False] = False
    rejection_code: str
    message_ptbr: str
    metrics: dict[str, Any] = Field(default_factory=dict)


class ClientBlockTelemetryCreate(BaseModel):
    attempted_filename: str = Field(min_length=1, max_length=255)
    rejection_code: str = Field(min_length=2, max_length=60)
    message_ptbr: str = Field(min_length=3, max_length=600)
    metrics: dict[str, Any] = Field(default_factory=dict)


class ClientBlockTelemetryResponse(BaseModel):
    recorded: bool
    blocked_attempts_count: int


class SampleDocInfoRead(BaseModel):
    filename: str
    label: str
    description: str
    kind: Literal["VALID", "INVALID"]
    expected_outcome: str
    recommended_rule_code: str | None
    size_bytes: int
