"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FolderCheck,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
} from "lucide-react";
import {
  fetchPaymentStatus,
  fetchRequests,
  getExportZipUrl,
  getStoredAuth,
  type AuthSession,
  type CollectionRequestSummary,
  type DashboardKPIs,
  type PaymentStatusResponse,
} from "@/lib/api";
import {
  getLandingPreviewMode,
  setLandingPreviewMode,
  VIEW_MODE_EVENT,
} from "@/components/AppShell";
import { CheckoutPaywallModal } from "@/components/CheckoutPaywallModal";
import { LandingPageView } from "@/components/LandingPageView";
import { SectorBadge, StatusBadge } from "@/components/StatusBadge";

const EMPTY_KPIS: DashboardKPIs = {
  ready_for_review_count: 0,
  pending_client_count: 0,
  pending_assisted_review_count: 0,
  completed_archived_count: 0,
  total_blocked_attempts: 0,
  saved_minutes_estimate: 0,
};

function formatCentsBrl(cents: number): string {
  const safe = Math.max(0, Math.trunc(cents || 0));
  const reais = Math.floor(safe / 100);
  const centavos = safe % 100;
  return `R$ ${reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${centavos
    .toString()
    .padStart(2, "0")}`;
}

function AuthenticatedDashboard({
  onOpenLandingPreview,
}: {
  onOpenLandingPreview: () => void;
}) {
  const [kpis, setKpis] = useState<DashboardKPIs>(EMPTY_KPIS);
  const [requests, setRequests] = useState<CollectionRequestSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusResponse | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [pendingZipUrl, setPendingZipUrl] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, pay] = await Promise.all([
        fetchRequests(statusFilter === "ALL" ? undefined : statusFilter),
        fetchPaymentStatus(),
      ]);
      setKpis(data.kpis);
      setRequests(data.items);
      setPaymentStatus(pay);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar solicitações.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getPortalUrl = (token: string) => {
    if (typeof window === "undefined") return `/c/${token}`;
    return `${window.location.origin}/c/${token}`;
  };

  const handleCopyLink = async (req: CollectionRequestSummary) => {
    const url = getPortalUrl(req.public_token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(req.id);
      setTimeout(() => setCopiedId((prev) => (prev === req.id ? null : prev)), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const getWhatsAppHref = (req: CollectionRequestSummary) => {
    const portalUrl = getPortalUrl(req.public_token);
    const msg = `Olá ${req.client_name}! Segue o link seguro para enviar os documentos de "${req.template_name}" (Protocolo ${req.protocol_code}). O portal confere a nitidez e validade na hora: ${portalUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const formatSavedHours = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Central de Coleta &amp; Homologação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhe dossiês 100% conferidos automaticamente antes mesmo de chegar à mesa do analista.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenLandingPreview}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-zinc-200"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
            Simulador Onboarding Mágico
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs hover:bg-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </button>
          <Link
            href="/requests/new"
            className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-4 py-2 text-sm font-semibold text-ice shadow-2xs hover:bg-graphite"
          >
            <Plus className="h-4 w-4" />
            Gerar Novo Link
          </Link>
        </div>
      </div>

      {/* Banner de Assinatura / Checkout Mercado Pago */}
      {paymentStatus && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-5 py-3.5 shadow-2xs ${
            paymentStatus.is_unlocked
              ? "border-emerald-300/80 bg-emerald-50/75"
              : "border-steel/40 bg-obsidian text-ice"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
                paymentStatus.is_unlocked
                  ? "border-emerald-300 bg-white text-emerald-700"
                  : "border-emerald-500/40 bg-graphite text-emerald-400"
              }`}
            >
              {paymentStatus.is_unlocked ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div>
              <p
                className={`font-display text-sm font-bold ${
                  paymentStatus.is_unlocked ? "text-emerald-950" : "text-ice"
                }`}
              >
                {paymentStatus.is_unlocked
                  ? "Plano Pro B2B Ativo • Downloads .ZIP e Certificados SHA-256 Liberados"
                  : "Plano Trial Ativo • Coleta Ilimitada Liberada (Downloads .ZIP bloqueados no Paywall)"}
              </p>
              <p
                className={`text-xs ${
                  paymentStatus.is_unlocked ? "text-emerald-800" : "text-silver/80"
                }`}
              >
                {paymentStatus.is_unlocked
                  ? `Assinatura confirmada (${paymentStatus.payment_provider || "MERCADOPAGO"}).`
                  : `Ative o Plano Pro por ${formatCentsBrl(paymentStatus.plan_price_cents)}/mês via Pix Instantâneo ou Cartão Mercado Pago para baixar os pacotes .ZIP.`}
              </p>
            </div>
          </div>

          {!paymentStatus.is_unlocked && (
            <button
              type="button"
              onClick={() => {
                setPendingZipUrl(null);
                setPaywallOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {`Desbloquear Plano Pro (${formatCentsBrl(paymentStatus.plan_price_cents)}/mês)`}
            </button>
          )}
        </div>
      )}

      {/* 4 KPIs de Alto Impacto */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-emerald-300/80 bg-emerald-50/60 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              Dossiês Prontos p/ Baixar
            </span>
            <FolderCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-emerald-950 tabular-nums">
            {kpis.ready_for_review_count}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80">
            100% conformidade pré-validada
          </p>
        </div>

        <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Coletas em Andamento
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {kpis.pending_client_count + (kpis.pending_assisted_review_count || 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.pending_assisted_review_count > 0
              ? `${kpis.pending_assisted_review_count} em revisão assistida`
              : "Aguardando envio pelo cliente"}
          </p>
        </div>

        <div className="rounded-md border border-zinc-300 bg-zinc-100/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-700">
              Envios Ruins Barrados Sozinhos
            </span>
            <ShieldCheck className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {kpis.total_blocked_attempts}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Cobranças no WhatsApp evitadas
          </p>
        </div>

        <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Tempo de Analista Poupado
            </span>
            <Timer className="h-4 w-4 text-slate-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {formatSavedHours(kpis.saved_minutes_estimate)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Estimativa de 8 min por arquivo barrado
          </p>
        </div>
      </div>

      {/* Filtros & Tabela de Solicitações */}
      <div className="overflow-hidden rounded-md border border-zinc-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-100/60 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Solicitações de Onboarding
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ALL", label: "Todas" },
              { id: "READY_FOR_REVIEW", label: "Prontas p/ Baixar" },
              { id: "PENDING_ASSISTED_REVIEW", label: "Revisão Assistida" },
              { id: "PENDING_CLIENT", label: "Em Andamento" },
              { id: "COMPLETED_ARCHIVED", label: "Arquivadas" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.id
                    ? "border-obsidian bg-obsidian text-ice"
                    : "border-zinc-300 bg-white text-slate-600 hover:bg-zinc-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="border-b border-rose-300/80 bg-rose-50/75 px-5 py-3 text-sm text-rose-800">
            {error} — verifique se a API FastAPI está rodando e acessível.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
            <thead className="bg-zinc-100/90 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Protocolo &amp; Cliente</th>
                <th className="px-5 py-3.5">Checklist / Playbook</th>
                <th className="px-5 py-3.5">Progresso</th>
                <th className="px-5 py-3.5">Bloqueios Evitados</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading && requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Carregando solicitações...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Nenhuma solicitação encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                requests.map((req) => {
                  const pct =
                    req.total_items_count > 0
                      ? Math.round((req.validated_items_count / req.total_items_count) * 100)
                      : 0;

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/requests/${req.id}`}
                            className="font-mono text-xs font-bold text-slate-900 hover:underline tabular-nums"
                          >
                            {req.protocol_code}
                          </Link>
                          {req.files_purged_at && (
                            <span className="inline-flex items-center gap-1 rounded-sm border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                              <Trash2 className="h-2.5 w-2.5" />
                              LGPD Expurgado
                            </span>
                          )}
                        </div>
                        <Link
                          href={`/requests/${req.id}`}
                          className="mt-0.5 block font-semibold text-slate-900 hover:text-slate-700"
                        >
                          {req.client_name}
                        </Link>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {req.target_tax_id_formatted}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-slate-800">{req.template_name}</div>
                        <div className="mt-1">
                          <SectorBadge sector={req.template_sector} />
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="w-36">
                          <div className="flex items-center justify-between font-mono text-xs font-medium text-slate-700 tabular-nums">
                            <span>
                              {req.validated_items_count}/{req.total_items_count} itens
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-sm bg-zinc-200">
                            <div
                              className={`h-full rounded-sm transition-all ${
                                pct === 100 ? "bg-emerald-600" : "bg-obsidian"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1 rounded-sm border border-zinc-300 bg-zinc-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {req.blocked_attempts_count} barrado(s)
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={req.status} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(req)}
                            title="Copiar link do portal do cliente"
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-zinc-100"
                          >
                            {copiedId === req.id ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Link
                              </>
                            )}
                          </button>

                          <a
                            href={getWhatsAppHref(req)}
                            target="_blank"
                            rel="noreferrer"
                            title="Enviar link pré-formatado no WhatsApp"
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300/80 bg-emerald-50/75 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          <Link
                            href={`/c/${req.public_token}`}
                            title="Abrir Portal do Cliente"
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-zinc-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Portal
                          </Link>

                          <a
                            href={getExportZipUrl(req.id, true)}
                            onClick={(e) => {
                              if (!paymentStatus?.is_unlocked) {
                                e.preventDefault();
                                setPendingZipUrl(getExportZipUrl(req.id, true));
                                setPaywallOpen(true);
                              }
                            }}
                            title={
                              paymentStatus?.is_unlocked
                                ? "Baixar Pacote Renomeado + Certificado (.ZIP)"
                                : "Ative o Plano Pro (Pix/Cartão) para liberar o download .ZIP"
                            }
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold ${
                              req.validated_items_count === req.total_items_count &&
                              req.total_items_count > 0
                                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                                : "border border-zinc-300 bg-zinc-100 text-slate-700 hover:bg-zinc-200"
                            }`}
                          >
                            {paymentStatus?.is_unlocked ? (
                              <Download className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            .ZIP
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CheckoutPaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        paymentStatus={paymentStatus}
        onUnlocked={(updated) => setPaymentStatus(updated)}
        pendingDownloadUrl={pendingZipUrl}
        blockedAttemptsSaved={kpis.total_blocked_attempts}
      />
    </div>
  );
}

export default function HomePage() {
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [landingPreview, setLandingPreview] = useState(false);

  useEffect(() => {
    const sync = () => {
      setAuth(getStoredAuth());
      setLandingPreview(getLandingPreviewMode());
    };
    sync();
    window.addEventListener("doccerto-auth-changed", sync);
    window.addEventListener(VIEW_MODE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("doccerto-auth-changed", sync);
      window.removeEventListener(VIEW_MODE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (!auth || landingPreview) {
    return (
      <LandingPageView
        activeSession={auth}
        onEnterDashboard={() => setLandingPreviewMode(false)}
      />
    );
  }

  return (
    <AuthenticatedDashboard
      onOpenLandingPreview={() => setLandingPreviewMode(true)}
    />
  );
}
