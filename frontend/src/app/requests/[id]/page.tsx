"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import {
  fetchPaymentStatus,
  fetchRequestDetail,
  fetchWhatsAppReminder,
  getExportZipUrl,
  getItemFileUrl,
  purgeRequestFiles,
  reviewSubmittedItem,
  updateRequestStatus,
  type CollectionRequestDetail,
  type PaymentStatusResponse,
  type SubmittedItemWithRule,
  type WhatsAppReminderResponse,
} from "@/lib/api";
import { formatBytes, formatDateTimePtBr } from "@/lib/br-docs";
import { CheckoutPaywallModal } from "@/components/CheckoutPaywallModal";
import { RejectionTelemetryCard } from "@/components/RejectionTelemetryCard";
import { SectorBadge, StatusBadge } from "@/components/StatusBadge";

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = params?.id;

  const [detail, setDetail] = useState<CollectionRequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewItem, setPreviewItem] = useState<SubmittedItemWithRule | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Assisted Review state
  const [reviewingRuleId, setReviewingRuleId] = useState<number | null>(null);
  const [rejectPromptRuleId, setRejectPromptRuleId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // WhatsApp Cobrança Helper state
  const [whatsAppLoading, setWhatsAppLoading] = useState(false);
  const [whatsAppModal, setWhatsAppModal] = useState<WhatsAppReminderResponse | null>(null);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  // Manual LGPD Purge state
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);

  // Paywall & Mercado Pago Checkout state
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusResponse | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!requestId) return;
    setLoading(true);
    setError(null);
    try {
      const [data, pay] = await Promise.all([
        fetchRequestDetail(requestId),
        fetchPaymentStatus(),
      ]);
      setDetail(data);
      setPaymentStatus(pay);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar dossiê.");
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleCopyPortalLink = async () => {
    if (!detail || typeof window === "undefined") return;
    const url = `${window.location.origin}/c/${detail.public_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleArchiveToggle = async () => {
    if (!detail) return;
    setUpdatingStatus(true);
    try {
      const nextStatus =
        detail.status === "COMPLETED_ARCHIVED" ? "READY_FOR_REVIEW" : "COMPLETED_ARCHIVED";
      await updateRequestStatus(detail.id, nextStatus);
      await loadDetail();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleApproveScan = async (ruleId: number) => {
    if (!detail) return;
    setReviewingRuleId(ruleId);
    setError(null);
    try {
      const updated = await reviewSubmittedItem(
        detail.id,
        ruleId,
        "APPROVE",
        "PDF escaneado conferido e aprovado pelo analista."
      );
      setDetail(updated);
      setActionNotice("PDF escaneado aprovado pelo analista.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao aprovar PDF escaneado.");
    } finally {
      setReviewingRuleId(null);
    }
  };

  const handleRejectScan = async (ruleId: number) => {
    if (!detail) return;
    setReviewingRuleId(ruleId);
    setError(null);
    try {
      const updated = await reviewSubmittedItem(
        detail.id,
        ruleId,
        "REJECT",
        rejectReason.trim() ||
          "PDF escaneado ilegível ou divergente do titular. Envie o PDF original ou foto mais nítida."
      );
      setDetail(updated);
      setRejectPromptRuleId(null);
      setRejectReason("");
      setActionNotice("PDF escaneado recusado; solicitação retornou para pendência do cliente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao recusar PDF escaneado.");
    } finally {
      setReviewingRuleId(null);
    }
  };

  const handleOpenWhatsAppHelper = async () => {
    if (!detail) return;
    setWhatsAppLoading(true);
    setError(null);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : undefined;
      const reminder = await fetchWhatsAppReminder(detail.id, origin);
      setWhatsAppModal(reminder);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar cobrança WhatsApp.");
    } finally {
      setWhatsAppLoading(false);
    }
  };

  const handleCopyWhatsAppMsg = async () => {
    if (!whatsAppModal) return;
    try {
      await navigator.clipboard.writeText(whatsAppModal.message_ptbr);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleManualPurge = async () => {
    if (!detail) return;
    setPurging(true);
    setError(null);
    try {
      const res = await purgeRequestFiles(detail.id);
      setConfirmPurge(false);
      setActionNotice(
        `Expurgo LGPD concluído: ${res.purged_files_count} arquivo(s) removidos (${formatBytes(res.bytes_freed)}), hashes SHA-256 preservados.`
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao expurgar arquivos LGPD.");
    } finally {
      setPurging(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="rounded-md border border-zinc-200 bg-white p-10 text-center font-mono text-xs uppercase tracking-wider text-slate-500">
        Carregando auditoria da solicitação...
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Link>
        <div className="rounded-md border border-rose-300/80 bg-rose-50/75 p-6 text-sm text-rose-800">
          {error || "Solicitação não encontrada."}
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const allValidated =
    detail.total_items_count > 0 &&
    detail.validated_items_count === detail.total_items_count;

  const formatExpiryShort = (iso: string | null | undefined) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(d);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o Painel
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={whatsAppLoading}
            onClick={() => void handleOpenWhatsAppHelper()}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300/80 bg-emerald-50/75 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {whatsAppLoading ? "Montando mensagem..." : "Gerar Mensagem de Cobrança WhatsApp"}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPortalLink()}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-zinc-100"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Link Copiado!" : "Copiar Link do Cliente"}
          </button>

          <Link
            href={`/c/${detail.public_token}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-zinc-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Abrir Portal Público
          </Link>

          {allValidated && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => void handleArchiveToggle()}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-zinc-100"
            >
              <Archive className="h-3.5 w-3.5" />
              {detail.status === "COMPLETED_ARCHIVED" ? "Reabrir Revisão" : "Marcar Arquivado"}
            </button>
          )}

          {!detail.files_purged_at && (
            confirmPurge ? (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-300/80 bg-rose-50/75 px-3 py-1.5">
                <span className="text-xs font-semibold text-rose-800">Confirmar expurgo?</span>
                <button
                  type="button"
                  disabled={purging}
                  onClick={() => void handleManualPurge()}
                  className="rounded-sm bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                >
                  {purging ? "Expurgando..." : "Sim, Expurgar"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPurge(false)}
                  className="rounded-sm border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-zinc-100"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPurge(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-300/80 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50/75"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Expurgar Arquivos (LGPD)
              </button>
            )
          )}

          <a
            href={getExportZipUrl(detail.id, true)}
            onClick={(e) => {
              if (!paymentStatus?.is_unlocked) {
                e.preventDefault();
                setPaywallOpen(true);
              }
            }}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-emerald-800"
          >
            {paymentStatus?.is_unlocked ? (
              <Download className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {paymentStatus?.is_unlocked
              ? "Baixar Pacote Renomeado + Protocolo (.ZIP)"
              : "Desbloquear & Baixar Pacote (.ZIP)"}
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-300/80 bg-rose-50/75 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {actionNotice && (
        <div className="rounded-md border border-emerald-300/80 bg-emerald-50/75 px-4 py-3 text-sm font-medium text-emerald-800">
          {actionNotice}
        </div>
      )}

      {/* Cabeçalho do Dossiê */}
      <div className="rounded-md border border-zinc-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-sm bg-obsidian px-2.5 py-1 font-mono text-xs font-bold text-ice tabular-nums">
                {detail.protocol_code}
              </span>
              <StatusBadge status={detail.status} />
              <SectorBadge sector={detail.template_sector} />
              {detail.files_purged_at ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  Arquivos Expurgados (SHA-256 Preservado)
                </span>
              ) : detail.expires_at ? (
                <span className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  LGPD: Expira em {formatExpiryShort(detail.expires_at)}
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">{detail.client_name}</h1>
            <p className="mt-1 text-sm text-slate-600 tabular-nums">
              CPF/CNPJ: <span className="font-mono font-semibold text-slate-800">{detail.target_tax_id_formatted}</span> ·{" "}
              Contato: {detail.client_email_or_phone}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Playbook: <span className="font-medium text-slate-700">{detail.template_name}</span> · Criado em{" "}
              <span className="font-mono tabular-nums">{formatDateTimePtBr(detail.created_at)}</span>
            </p>
          </div>

          <div className="rounded-md border border-zinc-200 bg-zinc-100/70 px-4 py-3 text-right tabular-nums">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Conformidade do Pacote
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {detail.validated_items_count}/{detail.total_items_count} homologados
            </p>
            <p className="font-mono text-xs font-medium text-slate-700">
              {detail.blocked_attempts_count} envio(s) ruim(ns) barrado(s)
            </p>
          </div>
        </div>
      </div>

      {/* Lista de Documentos Item a Item */}
      <div className="rounded-md border border-zinc-200 bg-white shadow-2xs">
        <div className="border-b border-zinc-200 bg-zinc-100/70 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Auditoria Forense dos Documentos Entregues
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {detail.items.map((item) => {
            const isOk = item.status === "VALIDATED";
            const isAssisted = item.status === "PENDING_ASSISTED_REVIEW";
            const hasBinary = (isOk || isAssisted) && !item.purged_at;
            const isPurged = Boolean(item.purged_at);

            return (
              <div key={item.rule.id} className="px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.rule.sort_order}. {item.rule.title}
                      </span>
                      <StatusBadge status={item.status} />
                      {isPurged && (
                        <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          Expurgado LGPD
                        </span>
                      )}
                    </div>

                    {isOk || isAssisted ? (
                      <div className="mt-2 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              isAssisted ? "text-slate-800" : "text-emerald-700"
                            }`}
                          >
                            {isAssisted ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Renomeado para: <code className="font-mono">{item.canonical_filename}</code>
                          </span>
                          <span>· Original: {item.original_filename}</span>
                          <span>· {formatBytes(item.size_bytes)}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                          {item.sharpness_score !== null && (
                            <span className="rounded-sm border border-emerald-300/80 bg-emerald-50/75 px-2 py-0.5 text-emerald-800">
                              Nitidez: {item.sharpness_score} (Ótima)
                            </span>
                          )}
                          {item.brightness_score !== null && (
                            <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5">
                              Luz: {item.brightness_score}/255
                            </span>
                          )}
                          {item.page_count > 0 && (
                            <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5">
                              {item.page_count} página(s)
                            </span>
                          )}
                          {item.detected_tax_id && (
                            <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-slate-800">
                              CPF/CNPJ Conferido
                            </span>
                          )}
                          {item.detected_doc_date && (
                            <span className="rounded-sm border border-slate-300 bg-slate-100 px-2 py-0.5 text-slate-800">
                              Data detectada: {item.detected_doc_date}
                            </span>
                          )}
                          {item.file_sha256 && (
                            <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-slate-600">
                              SHA-256: {item.file_sha256.slice(0, 14)}...
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">
                        Aguardando envio pelo cliente no portal público.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isAssisted && (
                      <>
                        <button
                          type="button"
                          disabled={reviewingRuleId === item.rule.id}
                          onClick={() => void handleApproveScan(item.rule.id)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Aprovar PDF Escaneado
                        </button>
                        <button
                          type="button"
                          disabled={reviewingRuleId === item.rule.id}
                          onClick={() => {
                            setRejectPromptRuleId(
                              rejectPromptRuleId === item.rule.id ? null : item.rule.id
                            );
                            setRejectReason("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-rose-300/80 bg-rose-50/75 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          Recusar e Pedir Reenvio
                        </button>
                      </>
                    )}

                    {hasBinary && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-zinc-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                    )}
                  </div>
                </div>

                {isAssisted && rejectPromptRuleId === item.rule.id && (
                  <div className="rounded-md border border-rose-300/80 bg-rose-50/75 p-3.5">
                    <label className="block text-xs font-semibold text-rose-900">
                      Motivo da recusa para o cliente:
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Ex.: O documento escaneado cortou o CPF ou pertence a outro titular."
                        className="min-w-0 flex-1 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={reviewingRuleId === item.rule.id}
                        onClick={() => void handleRejectScan(item.rule.id)}
                        className="rounded-md bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                      >
                        Confirmar Recusa
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Radar Zero-Cobrança */}
      <RejectionTelemetryCard
        logs={detail.validation_logs}
        blockedAttemptsCount={detail.blocked_attempts_count}
      />

      {/* Modal de Cobrança WhatsApp */}
      {whatsAppModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-md border border-zinc-300 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-100/70 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-emerald-300 bg-emerald-50 text-emerald-800">
                  <MessageCircle className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Mensagem Inteligente de Cobrança WhatsApp
                  </h3>
                  <p className="text-xs text-slate-500">
                    Lista pendências e motivos exatos já barrados pelo validador
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppModal(null)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-zinc-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {whatsAppModal.pending_items.length > 0 && (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Pendências detectadas ({whatsAppModal.pending_items.length})
                  </p>
                  <div className="space-y-1.5">
                    {whatsAppModal.pending_items.map((p) => (
                      <div
                        key={p.rule_id}
                        className="rounded-md border border-zinc-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">{p.rule_title}</span>
                          <span className="rounded-sm border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            {p.status}
                          </span>
                        </div>
                        {p.latest_rejection_reason_ptbr && (
                          <p className="mt-1 flex items-start gap-1 text-rose-800">
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>
                              Último bloqueio ({p.latest_rejection_code}): {p.latest_rejection_reason_ptbr}
                            </span>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Prévia da Mensagem
                </p>
                <textarea
                  readOnly
                  rows={8}
                  value={whatsAppModal.message_ptbr}
                  className="mt-1.5 w-full rounded-md border border-zinc-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="truncate font-mono text-[11px] text-slate-500">
                  {whatsAppModal.public_portal_url}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyWhatsAppMsg()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-zinc-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedWhatsApp ? "Mensagem Copiada!" : "Copiar Mensagem"}
                  </button>
                  <a
                    href={whatsAppModal.whatsapp_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Abrir WhatsApp (wa.me)
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Preview */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-md border border-zinc-300 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-100/70 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-slate-600" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {previewItem.canonical_filename}
                  </h3>
                  <p className="font-mono text-xs text-slate-500">
                    SHA-256: {previewItem.file_sha256}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-zinc-200 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-zinc-100 p-4">
              {previewItem.mime_type?.startsWith("image/") ? (
                <img
                  src={getItemFileUrl(detail.id, previewItem.rule.id)}
                  alt={previewItem.canonical_filename || "Documento"}
                  className="mx-auto max-h-[72vh] rounded-md border border-zinc-300 bg-white shadow-xs"
                />
              ) : (
                <iframe
                  src={getItemFileUrl(detail.id, previewItem.rule.id)}
                  title={previewItem.canonical_filename || "PDF"}
                  className="h-[72vh] w-full rounded-md border border-zinc-300 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
      <CheckoutPaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        paymentStatus={paymentStatus}
        onUnlocked={(updated) => setPaymentStatus(updated)}
        pendingDownloadUrl={getExportZipUrl(detail.id, true)}
        blockedAttemptsSaved={detail.blocked_attempts_count}
      />
    </div>
  );
}
