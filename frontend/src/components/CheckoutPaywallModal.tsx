"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  createCardCheckout,
  createPixCheckout,
  fetchPaymentStatus,
  getStoredAuth,
  simulatePaymentConfirm,
  type PaymentStatusResponse,
} from "@/lib/api";

interface CheckoutPaywallModalProps {
  open: boolean;
  onClose: () => void;
  paymentStatus: PaymentStatusResponse | null;
  onUnlocked: (updated: PaymentStatusResponse) => void;
  pendingDownloadUrl?: string | null;
  blockedAttemptsSaved?: number;
}

function formatCentsBrl(cents: number): string {
  const safe = Math.max(0, Math.trunc(cents || 0));
  const reais = Math.floor(safe / 100);
  const centavos = safe % 100;
  return `R$ ${reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${centavos
    .toString()
    .padStart(2, "0")}`;
}

export function CheckoutPaywallModal({
  open,
  onClose,
  paymentStatus,
  onUnlocked,
  pendingDownloadUrl,
  blockedAttemptsSaved = 0,
}: CheckoutPaywallModalProps) {
  const [payerEmail, setPayerEmail] = useState("");
  const [pixLoading, setPixLoading] = useState(false);
  const [cardLoading, setCardLoading] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState<PaymentStatusResponse | null>(
    paymentStatus
  );
  const [isLocalHost, setIsLocalHost] = useState(false);

  useEffect(() => {
    setLocalStatus(paymentStatus);
  }, [paymentStatus]);

  useEffect(() => {
    const auth = getStoredAuth();
    setPayerEmail((prev) => prev || auth?.user.email || "");
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      setIsLocalHost(host === "localhost" || host === "127.0.0.1");
    }
  }, [open]);

  const activeStatus = localStatus || paymentStatus;
  const planStatus = activeStatus?.plan_status || "TRIAL";
  const isUnlocked = activeStatus?.is_unlocked ?? false;

  useEffect(() => {
    if (!open || isUnlocked || (planStatus !== "PENDING_PIX" && planStatus !== "PENDING_CARD")) {
      return;
    }
    let cancelled = false;
    const interval = window.setInterval(async () => {
      try {
        const latest = await fetchPaymentStatus();
        if (cancelled) return;
        setLocalStatus(latest);
        if (latest.is_unlocked) {
          onUnlocked(latest);
          if (pendingDownloadUrl) {
            window.location.href = pendingDownloadUrl;
          }
          onClose();
        }
      } catch {
        // ignore transient polling failure
      }
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [open, isUnlocked, planStatus, onUnlocked, onClose, pendingDownloadUrl]);

  if (!open) return null;

  const priceCents = activeStatus?.plan_price_cents || 9700;
  const pixCopyPaste = activeStatus?.pix_copy_paste || "";
  const pixQrBase64 = activeStatus?.pix_qr_base64 || "";
  const qrSrc = pixQrBase64
    ? pixQrBase64.startsWith("data:")
      ? pixQrBase64
      : `data:image/png;base64,${pixQrBase64}`
    : null;

  const handleGeneratePix = async () => {
    setErrorMsg(null);
    setPixLoading(true);
    try {
      const pix = await createPixCheckout(payerEmail);
      const updated: PaymentStatusResponse = {
        tenant_id: pix.tenant_id,
        tenant_name: activeStatus?.tenant_name || "Escritório",
        plan_status: pix.plan_status,
        is_unlocked: pix.plan_status === "ACTIVE_PRO",
        plan_price_cents: pix.amount_cents,
        payment_provider: pix.payment_provider,
        external_charge_id: pix.external_charge_id,
        pix_copy_paste: pix.pix_copy_paste,
        pix_qr_base64: pix.pix_qr_base64,
        unlocked_at: activeStatus?.unlocked_at ?? null,
      };
      setLocalStatus(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao gerar cobrança Pix.");
    } finally {
      setPixLoading(false);
    }
  };

  const handleCardCheckout = async () => {
    setErrorMsg(null);
    setCardLoading(true);
    try {
      const res = await createCardCheckout(payerEmail);
      if (res.checkout_url) {
        window.location.href = res.checkout_url;
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao iniciar Mercado Pago Checkout Pro."
      );
    } finally {
      setCardLoading(false);
    }
  };

  const handleSimulateConfirm = async () => {
    setErrorMsg(null);
    setSimLoading(true);
    try {
      const updated = await simulatePaymentConfirm();
      setLocalStatus(updated);
      onUnlocked(updated);
      if (pendingDownloadUrl) {
        window.location.href = pendingDownloadUrl;
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao simular confirmação.");
    } finally {
      setSimLoading(false);
    }
  };

  const handleCopyPix = async () => {
    if (!pixCopyPaste) return;
    try {
      await navigator.clipboard.writeText(pixCopyPaste);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doccerto-paywall-title"
        className="relative w-full max-w-2xl overflow-hidden rounded-md border border-steel/45 bg-graphite text-ice shadow-2xl"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-titanium/65 to-transparent"
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-steel/30 bg-obsidian px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-emerald-500/40 bg-emerald-950/50 text-emerald-400">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-titanium">
                SENS LABS // MERCADO PAGO CHECKOUT
              </span>
              <h2 id="doccerto-paywall-title" className="font-display text-base font-bold text-ice">
                Ativar Plano Pro B2B &amp; Liberar Downloads .ZIP
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de pagamento"
            className="rounded-md p-1.5 text-titanium hover:bg-elevated hover:text-ice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-6 p-6 md:grid-cols-[1.15fr_1fr]">
          {/* Coluna Esquerda: Benefícios & ROI */}
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Liberação Imediata • Tenant {activeStatus?.tenant_name || "B2B"}
            </span>

            <p className="text-sm leading-relaxed text-silver/85">
              A coleta e a pré-validação automática dos clientes continuam funcionando normalmente. Para exportar o{" "}
              <strong className="text-ice">Pacote .ZIP Renomeado</strong> e o{" "}
              <strong className="text-ice">Certificado de Conformidade SHA-256 (.PDF)</strong>, ative sua assinatura mensal:
            </p>

            <ul className="space-y-2 text-xs text-silver">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                Downloads ilimitados de dossiês `.ZIP` padronizados e certificados `SHA-256`
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                Templates ilimitados (Admissão CLT, Locação Imobiliária, Contábil, Despachante)
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                Expurgo automático LGPD preservando protocolo e hashes de auditoria
              </li>
            </ul>

            {blockedAttemptsSaved > 0 && (
              <div className="rounded-md border border-steel/35 bg-obsidian/80 p-3 font-mono text-[11px] text-silver">
                Economia já comprovada no seu painel:{" "}
                <strong className="text-emerald-400">
                  {blockedAttemptsSaved} envios ruins barrados (~{blockedAttemptsSaved * 8} min poupados)
                </strong>
              </div>
            )}
          </div>

          {/* Coluna Direita: Preço & Checkout Mercado Pago */}
          <div className="rounded-md border border-zinc-200 bg-white p-4 text-slate-900 shadow-lg">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Plano Pro B2B
                  </p>
                  <span className="rounded-sm border border-emerald-300/80 bg-emerald-50/75 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-800">
                    Mercado Pago
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-2xl font-extrabold tabular-nums text-slate-900">
                  {formatCentsBrl(priceCents)}
                  <span className="text-xs font-medium text-slate-500">/mês</span>
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200 bg-zinc-100">
                <QrCode className="h-5 w-5 text-slate-800" />
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {errorMsg && (
                <div className="rounded-md border border-rose-300/80 bg-rose-50/75 px-3 py-2 text-xs font-semibold text-rose-800">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  E-mail para comprovante (opcional)
                </label>
                <input
                  type="email"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  placeholder="financeiro@escritorio.com.br"
                  className="mt-1 w-full rounded-md border border-zinc-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-obsidian focus:bg-white focus:outline-none"
                />
              </div>

              {pixCopyPaste ? (
                <div className="space-y-2 rounded-md border border-zinc-300 bg-zinc-100/70 p-3 text-[11px]">
                  <p className="font-mono font-bold text-slate-900">
                    Pix Gerado ({activeStatus?.external_charge_id})
                  </p>
                  {qrSrc && (
                    <div className="flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrSrc}
                        alt="QR Code Pix Mercado Pago"
                        className="h-36 w-36 rounded-md border border-zinc-200 bg-white p-1.5"
                      />
                    </div>
                  )}
                  <p className="break-all rounded-sm border border-zinc-200 bg-white p-2 font-mono text-[10px] text-slate-700">
                    {pixCopyPaste}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyPix()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-obsidian px-3 py-2 text-xs font-bold text-ice transition hover:bg-graphite"
                  >
                    {copiedPix ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar Pix Copia e Cola
                      </>
                    )}
                  </button>
                  <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Aguardando confirmação automática via Webhook...
                  </p>
                  {isLocalHost && (
                    <button
                      type="button"
                      disabled={simLoading}
                      onClick={() => void handleSimulateConfirm()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-300/80 bg-emerald-50/75 px-3 py-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {simLoading
                        ? "Confirmando assinatura..."
                        : "Já Paguei / Simular Confirmação Pix (Local)"}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={pixLoading || cardLoading || simLoading}
                  onClick={() => void handleGeneratePix()}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  <QrCode className="h-4 w-4" />
                  {pixLoading
                    ? "Gerando QR Code Pix..."
                    : "Gerar QR Code Pix Instantâneo (Mercado Pago)"}
                </button>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-zinc-200" />
                <span className="mx-2 shrink-0 font-mono text-[10px] font-semibold uppercase text-slate-400">
                  ou
                </span>
                <div className="flex-grow border-t border-zinc-200" />
              </div>

              <button
                type="button"
                disabled={cardLoading || pixLoading || simLoading}
                onClick={() => void handleCardCheckout()}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-zinc-200 disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4 text-slate-700" />
                {cardLoading
                  ? "Redirecionando ao Mercado Pago..."
                  : "Pagar com Cartão em até 12x (Checkout Pro)"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
