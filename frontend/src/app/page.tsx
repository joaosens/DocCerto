"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FolderCheck,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Timer,
  Trash2,
} from "lucide-react";
import {
  fetchRequests,
  getExportZipUrl,
  type CollectionRequestSummary,
  type DashboardKPIs,
} from "@/lib/api";
import { SectorBadge, StatusBadge } from "@/components/StatusBadge";

const EMPTY_KPIS: DashboardKPIs = {
  ready_for_review_count: 0,
  pending_client_count: 0,
  pending_assisted_review_count: 0,
  completed_archived_count: 0,
  total_blocked_attempts: 0,
  saved_minutes_estimate: 0,
};

export default function DashboardPage() {
  const [kpis, setKpis] = useState<DashboardKPIs>(EMPTY_KPIS);
  const [requests, setRequests] = useState<CollectionRequestSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRequests(statusFilter === "ALL" ? undefined : statusFilter);
      setKpis(data.kpis);
      setRequests(data.items);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Central de Coleta & Homologação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhe dossiês 100% conferidos automaticamente antes mesmo de chegar à mesa do analista.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </button>
          <Link
            href="/requests/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Gerar Novo Link
          </Link>
        </div>
      </div>

      {/* 4 KPIs de Alto Impacto */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
              Dossiês Prontos p/ Baixar
            </span>
            <FolderCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-950 tabular-nums">
            {kpis.ready_for_review_count}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            100% conformidade pré-validada
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Coletas em Andamento
            </span>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
            {kpis.pending_client_count + (kpis.pending_assisted_review_count || 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.pending_assisted_review_count > 0
              ? `${kpis.pending_assisted_review_count} em revisão assistida`
              : "Aguardando envio pelo cliente"}
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
              Envios Ruins Barrados Sozinhos
            </span>
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-indigo-950 tabular-nums">
            {kpis.total_blocked_attempts}
          </p>
          <p className="mt-1 text-xs text-indigo-700">
            Cobranças no WhatsApp evitadas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tempo de Analista Poupado
            </span>
            <Timer className="h-5 w-5 text-slate-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
            {formatSavedHours(kpis.saved_minutes_estimate)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Estimativa de 8 min por arquivo barrado
          </p>
        </div>
      </div>

      {/* Filtros & Tabela de Solicitações */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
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
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="border-b border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-700">
            {error} — verifique se a API FastAPI está rodando em <code className="font-mono">localhost:8000</code>.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Protocolo & Cliente</th>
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
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/requests/${req.id}`}
                            className="font-mono text-xs font-bold text-indigo-700 hover:underline tabular-nums"
                          >
                            {req.protocol_code}
                          </Link>
                          {req.files_purged_at && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              <Trash2 className="h-2.5 w-2.5" />
                              LGPD Expurgado
                            </span>
                          )}
                        </div>
                        <Link
                          href={`/requests/${req.id}`}
                          className="mt-0.5 block font-semibold text-slate-900 hover:text-indigo-700"
                        >
                          {req.client_name}
                        </Link>
                        <span className="text-xs text-slate-500 tabular-nums">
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
                          <div className="flex items-center justify-between text-xs font-medium text-slate-700 tabular-nums">
                            <span>
                              {req.validated_items_count}/{req.total_items_count} itens validados
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${
                                pct === 100 ? "bg-emerald-500" : "bg-indigo-600"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 tabular-nums">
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {copiedId === req.id ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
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
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          <Link
                            href={`/c/${req.public_token}`}
                            title="Abrir Portal do Cliente"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Portal
                          </Link>

                          <a
                            href={getExportZipUrl(req.id)}
                            title="Baixar Pacote Renomeado + Certificado (.ZIP)"
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                              req.validated_items_count === req.total_items_count &&
                              req.total_items_count > 0
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                          >
                            <Download className="h-3.5 w-3.5" />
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
    </div>
  );
}
