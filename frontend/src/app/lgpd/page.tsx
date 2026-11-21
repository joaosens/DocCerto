"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  HardDrive,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  fetchLgpdPolicy,
  runLgpdPurgeExpired,
  updateLgpdPolicy,
  type LgpdPolicyResponse,
} from "@/lib/api";
import { formatBytes, formatDateTimePtBr } from "@/lib/br-docs";

export default function LgpdGovernancePage() {
  const [policy, setPolicy] = useState<LgpdPolicyResponse | null>(null);
  const [retentionDays, setRetentionDays] = useState<number>(30);
  const [autoPurge, setAutoPurge] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLgpdPolicy();
      setPolicy(data);
      setRetentionDays(data.lgpd_retention_days);
      setAutoPurge(data.lgpd_auto_purge);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar política LGPD.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await updateLgpdPolicy({
        lgpd_retention_days: retentionDays,
        lgpd_auto_purge: autoPurge,
      });
      setPolicy(updated);
      setMessage(
        `Política LGPD atualizada (${updated.lgpd_retention_days} dias) e prazos de expiração recalculados.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar política LGPD.");
    } finally {
      setSaving(false);
    }
  };

  const handlePurgeNow = async () => {
    setPurging(true);
    setMessage(null);
    setError(null);
    try {
      const result = await runLgpdPurgeExpired();
      setMessage(
        result.purged_files_count > 0
          ? `Varredura concluída: ${result.purged_files_count} arquivo(s) expurgados (${formatBytes(result.bytes_freed)} liberados) com SHA-256 preservado.`
          : "Nenhum dossiê vencido encontrado para expurgo neste momento."
      );
      await loadPolicy();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao executar varredura LGPD.");
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Governança LGPD & Expurgo Automático
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure a janela de retenção de documentos sensíveis. Binários expirados são removidos do disco preservando o protocolo e o hash SHA-256 para auditoria.
          </p>
        </div>

        <button
          type="button"
          disabled={purging}
          onClick={() => void handlePurgeNow()}
          className="inline-flex items-center gap-2 rounded-md border border-rose-300/80 bg-rose-50/75 px-4 py-2 text-sm font-semibold text-rose-800 shadow-2xs hover:bg-rose-100 disabled:opacity-60"
        >
          <Trash2 className="h-4 w-4" />
          {purging ? "Executando Expurgo..." : "Executar Expurgo Agora"}
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-300/80 bg-emerald-50/75 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-rose-300/80 bg-rose-50/75 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* KPIs LGPD */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Arquivos Expurgados
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {policy?.total_purged_files ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Em {policy?.total_purged_requests ?? 0} dossiê(s) com SHA-256 preservado
          </p>
        </div>

        <div className="rounded-md border border-zinc-300 bg-zinc-100/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-700">
              Armazenamento Liberado
            </span>
            <HardDrive className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {formatBytes(policy?.total_bytes_freed ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Zero retenção desnecessária de dados pessoais
          </p>
        </div>

        <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Dossiês Ativos no Storage
            </span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
            {policy?.active_requests_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {policy?.expiring_soon_count ?? 0} expirando nos próximos 7 dias
          </p>
        </div>
      </div>

      {/* Formulário de Política */}
      <form
        onSubmit={handleSavePolicy}
        className="space-y-5 rounded-md border border-zinc-200 bg-white p-6 shadow-2xs"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Política de Retenção do Escritório ({policy?.tenant_name || "Carregando..."})
          </h2>
          <button
            type="button"
            onClick={() => void loadPolicy()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Recarregar
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Prazo de Retenção dos Binários (dias)
            </label>
            <input
              type="number"
              min={1}
              max={3650}
              required
              value={retentionDays}
              onChange={(e) => setRetentionDays(Math.max(1, Number(e.target.value) || 30))}
              className="mt-1.5 w-full rounded-md border border-zinc-300 px-3.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-obsidian focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Após esse prazo desde a conclusão/criação do dossiê, os arquivos físicos ficam elegíveis ao expurgo.
            </p>
          </div>

          <div className="flex items-center">
            <label className="flex w-full cursor-pointer items-start gap-3 rounded-md border border-zinc-200 bg-slate-50 p-4">
              <input
                type="checkbox"
                checked={autoPurge}
                onChange={(e) => setAutoPurge(e.target.checked)}
                className="mt-1 h-4 w-4 rounded-sm border-zinc-300"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Expurgo Automático LGPD Ativado
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  Remove automaticamente arquivos vencidos no startup e ao listar solicitações no painel.
                </span>
              </div>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-obsidian px-5 py-2.5 text-sm font-semibold text-ice hover:bg-graphite disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Salvando Política..." : "Salvar Política LGPD"}
          </button>
        </div>
      </form>

      {/* Tabela de Auditoria LgpdPurgeLog */}
      <div className="overflow-hidden rounded-md border border-zinc-200 bg-white shadow-2xs">
        <div className="border-b border-zinc-200 bg-zinc-100/60 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Trilha de Auditoria de Expurgos (Hashes SHA-256 Preservados)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
            <thead className="bg-zinc-100/90 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-5 py-3">Protocolo</th>
                <th className="px-5 py-3">Arquivo Expurgado</th>
                <th className="px-5 py-3">SHA-256 Preservado</th>
                <th className="px-5 py-3">Espaço Liberado</th>
                <th className="px-5 py-3">Modo</th>
                <th className="px-5 py-3">Data / Hora</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {!policy || policy.purge_logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                    Nenhum registro de expurgo executado até o momento.
                  </td>
                </tr>
              ) : (
                policy.purge_logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono font-bold text-slate-900 tabular-nums">
                      {log.protocol_code}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {log.canonical_filename}
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-600">
                      {log.preserved_sha256 ? `${log.preserved_sha256.slice(0, 20)}...` : "-"}
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-700 tabular-nums">
                      {formatBytes(log.bytes_freed)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          log.trigger_mode === "AUTO_POLICY"
                            ? "border-slate-300 bg-zinc-100 text-slate-800"
                            : "border-amber-300/80 bg-amber-50/75 text-amber-800"
                        }`}
                      >
                        {log.trigger_mode}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-500 tabular-nums">
                      {formatDateTimePtBr(log.purged_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
