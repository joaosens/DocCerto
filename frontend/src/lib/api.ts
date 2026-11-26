export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export const AUTH_STORAGE_KEY = "doccerto_auth";

export type AllowedFormat = "IMAGE_ONLY" | "PDF_ONLY" | "PDF_OR_IMAGE";
export type TemplateSector = "CONTABIL" | "IMOBILIARIO" | "RH_ADMISSAO" | "DESPACHANTE";
export type RequestStatus =
  | "PENDING_CLIENT"
  | "PENDING_ASSISTED_REVIEW"
  | "READY_FOR_REVIEW"
  | "COMPLETED_ARCHIVED";

export interface TenantInfo {
  id: number;
  slug: string;
  name: string;
  cnpj: string;
  lgpd_retention_days: number;
  lgpd_auto_purge: boolean;
  plan_status?: string;
  plan_price_cents?: number;
  is_unlocked?: boolean;
}

export interface PaymentStatusResponse {
  tenant_id: number;
  tenant_name: string;
  plan_status: string;
  is_unlocked: boolean;
  plan_price_cents: number;
  payment_provider: string | null;
  external_charge_id: string | null;
  pix_copy_paste: string | null;
  pix_qr_base64: string | null;
  unlocked_at: string | null;
}

export interface CheckoutPixResponse {
  tenant_id: number;
  plan_status: string;
  payment_provider: string;
  external_charge_id: string;
  amount_cents: number;
  pix_copy_paste: string;
  pix_qr_base64: string | null;
}

export interface CheckoutCardResponse {
  tenant_id: number;
  plan_status: string;
  payment_provider: string;
  preference_id: string;
  amount_cents: number;
  checkout_url: string;
}

export interface SampleDocInfo {
  filename: string;
  label: string;
  description: string;
  kind: "VALID" | "INVALID";
  expected_outcome: string;
  recommended_rule_code: string | null;
  size_bytes: number;
}

export interface AnalystUserInfo {
  id: number;
  tenant_id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: AnalystUserInfo;
  tenant: TenantInfo;
}

export interface RequirementRule {
  id: number;
  template_id: number;
  code: string;
  title: string;
  instructions: string;
  sort_order: number;
  allowed_formats: AllowedFormat;
  min_pages: number;
  max_pages: number;
  min_sharpness_score: number;
  must_match_target_tax_id: boolean;
  required_keywords_csv: string | null;
  max_age_days: number | null;
  allow_scanned_pdf_assisted_review: boolean;
}

export interface PlaybookTemplate {
  id: number;
  slug: string;
  name: string;
  sector: TemplateSector | string;
  description: string;
  is_active: boolean;
  rules: RequirementRule[];
}

export interface PlaybookTemplateCreateInput {
  name: string;
  sector: TemplateSector;
  description: string;
  rules: Array<{
    code: string;
    title: string;
    instructions: string;
    sort_order: number;
    allowed_formats: AllowedFormat;
    min_pages: number;
    max_pages: number;
    min_sharpness_score: number;
    must_match_target_tax_id: boolean;
    required_keywords_csv: string | null;
    max_age_days: number | null;
    allow_scanned_pdf_assisted_review: boolean;
  }>;
}

export interface DashboardKPIs {
  ready_for_review_count: number;
  pending_client_count: number;
  pending_assisted_review_count: number;
  completed_archived_count: number;
  total_blocked_attempts: number;
  saved_minutes_estimate: number;
}

export interface CollectionRequestSummary {
  id: number;
  protocol_code: string;
  public_token: string;
  template_id: number;
  template_name: string;
  template_sector: string;
  client_name: string;
  client_email_or_phone: string;
  target_tax_id: string;
  target_tax_id_formatted: string;
  status: RequestStatus | string;
  blocked_attempts_count: number;
  validated_items_count: number;
  total_items_count: number;
  created_at: string;
  completed_at: string | null;
  expires_at: string | null;
  files_purged_at: string | null;
}

export interface CollectionRequestListResponse {
  kpis: DashboardKPIs;
  items: CollectionRequestSummary[];
}

export interface SubmittedItemWithRule {
  rule: RequirementRule;
  status: "MISSING" | "PENDING_ASSISTED_REVIEW" | "VALIDATED" | string;
  original_filename: string | null;
  canonical_filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  file_sha256: string | null;
  sharpness_score: number | null;
  brightness_score: number | null;
  page_count: number;
  detected_tax_id: string | null;
  detected_doc_date: string | null;
  validated_at: string | null;
  purged_at: string | null;
  review_notes: string | null;
}

export interface ValidationAttemptLog {
  id: number;
  request_id: number;
  rule_id: number;
  rule_code: string;
  rule_title: string;
  attempted_filename: string;
  passed: boolean;
  rejection_code: string;
  rejection_reason_ptbr: string;
  measured_metrics: Record<string, unknown>;
  attempted_at: string;
}

export interface CollectionRequestDetail extends CollectionRequestSummary {
  template_description: string;
  items: SubmittedItemWithRule[];
  validation_logs: ValidationAttemptLog[];
}

export interface WhatsAppPendingItem {
  rule_id: number;
  rule_code: string;
  rule_title: string;
  status: string;
  latest_rejection_code: string | null;
  latest_rejection_reason_ptbr: string | null;
  latest_attempted_filename: string | null;
}

export interface WhatsAppReminderResponse {
  message_ptbr: string;
  whatsapp_url: string;
  pending_items: WhatsAppPendingItem[];
  rejected_attempts_summary: string[];
  public_portal_url: string;
}

export interface LgpdPurgeLog {
  id: number;
  tenant_id: number;
  request_id: number;
  protocol_code: string;
  rule_id: number;
  canonical_filename: string;
  preserved_sha256: string;
  bytes_freed: number;
  trigger_mode: string;
  purged_at: string;
}

export interface LgpdPolicyResponse {
  tenant_id: number;
  tenant_name: string;
  lgpd_retention_days: number;
  lgpd_auto_purge: boolean;
  total_purged_files: number;
  total_purged_requests: number;
  total_bytes_freed: number;
  active_requests_count: number;
  expiring_soon_count: number;
  purge_logs: LgpdPurgeLog[];
}

export interface LgpdPurgeExecutionResponse {
  purged_requests_count: number;
  purged_files_count: number;
  bytes_freed: number;
  trigger_mode: string;
  logs: LgpdPurgeLog[];
}

export interface PublicPortalChecklist {
  protocol_code: string;
  public_token: string;
  client_name: string;
  target_tax_id_masked: string;
  target_tax_id_type: "CPF" | "CNPJ" | string;
  template_name: string;
  template_sector: string;
  template_description: string;
  status: string;
  blocked_attempts_count: number;
  validated_items_count: number;
  assisted_review_items_count: number;
  total_items_count: number;
  items: SubmittedItemWithRule[];
}

export interface UploadAcceptedResult {
  passed: true;
  requires_assisted_review: boolean;
  rejection_code: string;
  message_ptbr: string;
  metrics: Record<string, unknown>;
  item: SubmittedItemWithRule;
  request_completed: boolean;
  request_status: string;
}

export interface UploadRejectedResult {
  passed: false;
  rejection_code: string;
  message_ptbr: string;
  metrics: Record<string, unknown>;
}

export function getStoredAuth(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || typeof parsed.access_token !== "string" || !parsed.access_token) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredAuth(auth: AuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  window.dispatchEvent(new Event("doccerto-auth-changed"));
}

export function clearStoredAuth(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.dispatchEvent(new Event("doccerto-auth-changed"));
}

export function getAccessToken(): string | null {
  return getStoredAuth()?.access_token ?? null;
}

async function handleJson<T>(resp: Response, redirectOn401 = false): Promise<T> {
  if (resp.status === 401 && redirectOn401) {
    clearStoredAuth();
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/" &&
      !window.location.pathname.startsWith("/login") &&
      !window.location.pathname.startsWith("/signup") &&
      !window.location.pathname.startsWith("/c/")
    ) {
      window.location.href = "/login";
    }
  }
  if (!resp.ok) {
    let message = `Erro HTTP ${resp.status}`;
    try {
      const payload = await resp.json();
      message = payload.detail || payload.message_ptbr || message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return resp.json() as Promise<T>;
}

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<AuthSession> {
  const resp = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const auth = await handleJson<AuthSession>(resp, false);
  setStoredAuth(auth);
  return auth;
}

export interface SignupInput {
  company_name: string;
  cnpj: string;
  sector: TemplateSector;
  full_name: string;
  email: string;
  password: string;
}

export async function signupTenantAccount(payload: SignupInput): Promise<AuthSession> {
  const resp = await fetch(`${API_BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const auth = await handleJson<AuthSession>(resp, false);
  setStoredAuth(auth);
  return auth;
}

export async function demoLogin(tenantSlug = "exata-contabil"): Promise<AuthSession> {
  const resp = await fetch(`${API_BASE_URL}/api/auth/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tenant_slug: tenantSlug }),
  });
  const auth = await handleJson<AuthSession>(resp, false);
  setStoredAuth(auth);
  return auth;
}

export async function fetchAuthMe(): Promise<{ user: AnalystUserInfo; tenant: TenantInfo }> {
  const resp = await authFetch("/api/auth/me", { cache: "no-store" });
  return handleJson<{ user: AnalystUserInfo; tenant: TenantInfo }>(resp, true);
}

export async function fetchTemplates(): Promise<PlaybookTemplate[]> {
  const resp = await authFetch("/api/templates", { cache: "no-store" });
  return handleJson<PlaybookTemplate[]>(resp, true);
}

export async function createTemplate(
  payload: PlaybookTemplateCreateInput
): Promise<PlaybookTemplate> {
  const resp = await authFetch("/api/templates", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<PlaybookTemplate>(resp, true);
}

export async function fetchRequests(
  statusFilter?: string
): Promise<CollectionRequestListResponse> {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
  const resp = await authFetch(`/api/requests${qs}`, { cache: "no-store" });
  return handleJson<CollectionRequestListResponse>(resp, true);
}

export async function createCollectionRequest(payload: {
  template_id: number;
  client_name: string;
  client_email_or_phone: string;
  target_tax_id: string;
}): Promise<CollectionRequestSummary> {
  const resp = await authFetch("/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<CollectionRequestSummary>(resp, true);
}

export async function fetchRequestDetail(id: number | string): Promise<CollectionRequestDetail> {
  const resp = await authFetch(`/api/requests/${id}`, { cache: "no-store" });
  return handleJson<CollectionRequestDetail>(resp, true);
}

export async function updateRequestStatus(
  id: number | string,
  status: RequestStatus
): Promise<CollectionRequestSummary> {
  const resp = await authFetch(`/api/requests/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return handleJson<CollectionRequestSummary>(resp, true);
}

export async function reviewSubmittedItem(
  requestId: number | string,
  ruleId: number | string,
  action: "APPROVE" | "REJECT",
  reasonPtbr?: string
): Promise<CollectionRequestDetail> {
  const resp = await authFetch(`/api/requests/${requestId}/items/${ruleId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, reason_ptbr: reasonPtbr || null }),
  });
  return handleJson<CollectionRequestDetail>(resp, true);
}

export async function fetchWhatsAppReminder(
  requestId: number | string,
  portalBaseUrl?: string
): Promise<WhatsAppReminderResponse> {
  const qs = portalBaseUrl ? `?portal_base_url=${encodeURIComponent(portalBaseUrl)}` : "";
  const resp = await authFetch(`/api/requests/${requestId}/whatsapp-reminder${qs}`, {
    cache: "no-store",
  });
  return handleJson<WhatsAppReminderResponse>(resp, true);
}

export async function fetchLgpdPolicy(): Promise<LgpdPolicyResponse> {
  const resp = await authFetch("/api/lgpd/policy", { cache: "no-store" });
  return handleJson<LgpdPolicyResponse>(resp, true);
}

export async function updateLgpdPolicy(payload: {
  lgpd_retention_days: number;
  lgpd_auto_purge: boolean;
}): Promise<LgpdPolicyResponse> {
  const resp = await authFetch("/api/lgpd/policy", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<LgpdPolicyResponse>(resp, true);
}

export async function runLgpdPurgeExpired(): Promise<LgpdPurgeExecutionResponse> {
  const resp = await authFetch("/api/lgpd/purge-expired", {
    method: "POST",
  });
  return handleJson<LgpdPurgeExecutionResponse>(resp, true);
}

export async function purgeRequestFiles(
  requestId: number | string
): Promise<LgpdPurgeExecutionResponse> {
  const resp = await authFetch(`/api/requests/${requestId}/purge-files`, {
    method: "POST",
  });
  return handleJson<LgpdPurgeExecutionResponse>(resp, true);
}

export function getExportZipUrl(id: number | string, enforcePaywall = false): string {
  const token = getAccessToken();
  const params = new URLSearchParams();
  if (token) params.set("access_token", token);
  if (enforcePaywall) params.set("enforce_paywall", "true");
  const qs = params.toString();
  return `${API_BASE_URL}/api/requests/${id}/export-zip${qs ? `?${qs}` : ""}`;
}

export async function fetchPaymentStatus(): Promise<PaymentStatusResponse> {
  const resp = await authFetch("/api/payments/status", { cache: "no-store" });
  return handleJson<PaymentStatusResponse>(resp, true);
}

export async function createPixCheckout(payerEmail?: string): Promise<CheckoutPixResponse> {
  const resp = await authFetch("/api/payments/checkout-pix", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(payerEmail?.trim() ? { payer_email: payerEmail.trim() } : {}),
    }),
  });
  return handleJson<CheckoutPixResponse>(resp, true);
}

export async function createCardCheckout(payerEmail?: string): Promise<CheckoutCardResponse> {
  const resp = await authFetch("/api/payments/checkout-card", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(payerEmail?.trim() ? { payer_email: payerEmail.trim() } : {}),
    }),
  });
  return handleJson<CheckoutCardResponse>(resp, true);
}

export async function simulatePaymentConfirm(): Promise<PaymentStatusResponse> {
  const resp = await authFetch("/api/payments/simulate-confirm", {
    method: "POST",
  });
  return handleJson<PaymentStatusResponse>(resp, true);
}

export async function fetchSampleDocs(): Promise<SampleDocInfo[]> {
  const resp = await fetch(`${API_BASE_URL}/api/public/samples`, {
    cache: "no-store",
  });
  return handleJson<SampleDocInfo[]>(resp, false);
}

export async function fetchSampleDocAsFile(
  sample: SampleDocInfo,
  publicToken?: string,
  ruleId?: number
): Promise<File> {
  const params = new URLSearchParams();
  if (publicToken) params.set("public_token", publicToken);
  if (ruleId) params.set("rule_id", String(ruleId));
  const qs = params.toString();
  const resp = await fetch(
    `${API_BASE_URL}/api/public/samples/${encodeURIComponent(sample.filename)}${qs ? `?${qs}` : ""}`,
    { cache: "no-store" }
  );
  if (!resp.ok) {
    throw new Error(`Falha ao baixar amostra '${sample.filename}' (HTTP ${resp.status}).`);
  }
  const blob = await resp.blob();
  const mime =
    sample.filename.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg";
  return new File([blob], sample.filename, { type: mime });
}

export function getItemFileUrl(requestId: number | string, ruleId: number | string): string {
  const token = getAccessToken();
  const suffix = token ? `?access_token=${encodeURIComponent(token)}` : "";
  return `${API_BASE_URL}/api/requests/${requestId}/items/${ruleId}/file${suffix}`;
}

export async function fetchPublicChecklist(token: string): Promise<PublicPortalChecklist> {
  const resp = await fetch(`${API_BASE_URL}/api/public/c/${encodeURIComponent(token)}`, {
    cache: "no-store",
  });
  return handleJson<PublicPortalChecklist>(resp, false);
}

export async function uploadDocument(
  token: string,
  ruleId: number,
  file: File
): Promise<{ status: number; data: UploadAcceptedResult | UploadRejectedResult }> {
  const formData = new FormData();
  formData.append("file", file);
  const resp = await fetch(
    `${API_BASE_URL}/api/public/c/${encodeURIComponent(token)}/rules/${ruleId}/upload`,
    {
      method: "POST",
      body: formData,
    }
  );
  const data = (await resp.json()) as UploadAcceptedResult | UploadRejectedResult;
  if (!resp.ok && resp.status !== 422) {
    throw new Error(
      ("message_ptbr" in data && data.message_ptbr) || `Falha no envio (HTTP ${resp.status}).`
    );
  }
  return { status: resp.status, data };
}

export async function recordClientBlock(
  token: string,
  ruleId: number,
  payload: {
    attempted_filename: string;
    rejection_code: string;
    message_ptbr: string;
    metrics: Record<string, unknown>;
  }
): Promise<{ recorded: boolean; blocked_attempts_count: number }> {
  const resp = await fetch(
    `${API_BASE_URL}/api/public/c/${encodeURIComponent(token)}/rules/${ruleId}/client-block`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleJson<{ recorded: boolean; blocked_attempts_count: number }>(resp, false);
}
