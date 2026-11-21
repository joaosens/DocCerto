"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Eye, FileCheck2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import {
  fetchPublicChecklist,
  fetchSampleAsFile,
  fetchSampleDocs,
  recordClientBlock,
  uploadDocument,
  type PublicPortalChecklist,
  type SampleDocInfo,
} from "@/lib/api";
import { prevalidateFileInBrowser } from "@/lib/client-prevalidator";
import { SmartDocumentSlot, type SlotFeedback } from "@/components/SmartDocumentSlot";
import { TestSamplePicker } from "@/components/TestSamplePicker";
import { SectorBadge } from "@/components/StatusBadge";

export default function PublicClientPortalPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [checklist, setChecklist] = useState<PublicPortalChecklist | null>(null);
  const [samples, setSamples] = useState<SampleDocInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyRuleId, setBusyRuleId] = useState<number | null>(null);
  const [feedbackByRule, setFeedbackByRule] = useState<Record<number, SlotFeedback>>({});

  const loadChecklist = useCallback(async () => {
    if (!token) return;
    try {
      const [data, sampleList] = await Promise.all([
        fetchPublicChecklist(token),
        fetchSampleDocs().catch(() => [] as SampleDocInfo[]),
      ]);
      setChecklist(data);
      setSamples(sampleList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Link de coleta inválido ou expirado.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadChecklist();
  }, [loadChecklist]);

  const handleFileSubmission = async (ruleId: number, file: File) => {
    if (!token || !checklist) return;
    const targetItem = checklist.items.find((i) => i.rule.id === ruleId);
    if (!targetItem) return;

    setBusyRuleId(ruleId);
    setFeedbackByRule((prev) => ({
      ...prev,
      [ruleId]: {
        type: "scanning",
        source: "browser",
        code: "SCANNING",
        message: "Executando pré-leitura óptica e estrutural instantânea no navegador...",
      },
    }));

    try {
      // Barreira 1: Client-Side instantâneo (< 300ms) no <canvas> / bytes
      const precheck = await prevalidateFileInBrowser(file, {
        allowed_formats: targetItem.rule.allowed_formats,
        min_sharpness_score: targetItem.rule.min_sharpness_score,
      });

      if (!precheck.passed) {
        setFeedbackByRule((prev) => ({
          ...prev,
          [ruleId]: {
            type: "error",
            source: "browser",
            code: precheck.rejection_code,
            message: precheck.message_ptbr,
            metrics: precheck.metrics,
          },
        }));

        try {
          const telemetry = await recordClientBlock(token, ruleId, {
            attempted_filename: file.name,
            rejection_code: precheck.rejection_code,
            message_ptbr: precheck.message_ptbr,
            metrics: precheck.metrics,
          });
          setChecklist((prev) =>
            prev
              ? { ...prev, blocked_attempts_count: telemetry.blocked_attempts_count }
              : prev
          );
        } catch {
          // telemetria não impede o feedback imediato
        }
        return;
      }

      // Barreira 2: Revalidação rigorosa 100% determinística no backend FastAPI
      setFeedbackByRule((prev) => ({
        ...prev,
        [ruleId]: {
          type: "scanning",
          source: "server",
          code: "AUDITING",
          message: `${precheck.message_ptbr} Confirmando regras de CPF, data e integridade no servidor...`,
        },
      }));

      const response = await uploadDocument(token, ruleId, file);
      if (response.status === 422 || !response.data.passed) {
        const rejected = response.data;
        setFeedbackByRule((prev) => ({
          ...prev,
          [ruleId]: {
            type: "error",
            source: "server",
            code: rejected.rejection_code,
            message: rejected.message_ptbr,
            metrics: rejected.metrics,
          },
        }));
        await loadChecklist();
        return;
      }

      if (response.data.requires_assisted_review) {
        setFeedbackByRule((prev) => ({
          ...prev,
          [ruleId]: {
            type: "assisted",
            source: "server",
            code: response.data.rejection_code,
            message: response.data.message_ptbr,
            metrics: response.data.metrics,
          },
        }));
      } else {
        setFeedbackByRule((prev) => {
          const next = { ...prev };
          delete next[ruleId];
          return next;
        });
      }
      await loadChecklist();
    } catch (err) {
      setFeedbackByRule((prev) => ({
        ...prev,
        [ruleId]: {
          type: "error",
          source: "server",
          code: "UPLOAD_ERROR",
          message: err instanceof Error ? err.message : "Erro ao processar arquivo.",
        },
      }));
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleInjectSample = async (ruleId: number, filename: string) => {
    if (!token) return;
    const slotEl = document.getElementById(`slot-rule-${ruleId}`);
    if (slotEl) {
      slotEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const sampleFile = await fetchSampleAsFile(filename, token, ruleId);
    await handleFileSubmission(ruleId, sampleFile);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-slate-500">
        Carregando seu checklist seguro de documentos...
      </div>
    );
  }

  if (error || !checklist) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-md border border-rose-300/80 bg-white p-6 text-center shadow-2xs">
          <h1 className="font-display text-lg font-bold text-slate-900">Link indisponível</h1>
          <p className="mt-2 text-sm text-rose-700">{error || "Solicitação não encontrada."}</p>
        </div>
      </div>
    );
  }

  const assistedCount = checklist.assisted_review_items_count ?? 0;
  const submittedCount = checklist.validated_items_count + assistedCount;
  const missingCount = Math.max(0, checklist.total_items_count - submittedCount);
  const progressPct =
    checklist.total_items_count > 0
      ? Math.round((submittedCount / checklist.total_items_count) * 100)
      : 0;
  const isAllValidated =
    checklist.validated_items_count === checklist.total_items_count &&
    checklist.total_items_count > 0;
  const isAllSubmittedAwaitingReview =
    missingCount === 0 && assistedCount > 0 && !isAllValidated;

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      {/* Cabeçalho Mobile-First Sens Labs Factory */}
      <header className="border-b border-zinc-200 bg-zinc-100/90">
        <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-steel/40 bg-obsidian text-ice">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <span className="font-display text-sm font-bold text-slate-900">DocCerto</span>
              <SectorBadge sector={checklist.template_sector} />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-300/80 bg-emerald-50/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800">
              <Lock className="h-3 w-3" />
              Ambiente Seguro · Zero Cadastro
            </div>
          </div>

          <div className="mt-4">
            <p className="font-mono text-xs font-medium text-slate-500 tabular-nums">
              Protocolo {checklist.protocol_code} · Titular {checklist.target_tax_id_type}{" "}
              {checklist.target_tax_id_masked}
            </p>
            <h1 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Olá, {checklist.client_name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {checklist.template_name} — cada arquivo é conferido na hora para evitar idas e vindas.
            </p>
          </div>

          {/* Barra de Progresso */}
          <div className="mt-4 rounded-md border border-zinc-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-semibold tabular-nums">
              <span
                className={
                  isAllValidated
                    ? "text-emerald-800"
                    : isAllSubmittedAwaitingReview
                      ? "text-slate-800"
                      : "text-slate-800"
                }
              >
                {isAllValidated
                  ? "Todos os documentos foram validados com sucesso!"
                  : isAllSubmittedAwaitingReview
                    ? "Envios concluídos — aguardando revisão assistida de PDF escaneado"
                    : missingCount === 1
                      ? "Falta 1 documento para concluir"
                      : `Faltam ${missingCount} documentos para concluir`}
              </span>
              <span className="text-slate-600">
                {submittedCount}/{checklist.total_items_count} ({progressPct}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-sm bg-zinc-200">
              <div
                className={`h-full rounded-sm transition-all duration-300 ${
                  isAllValidated
                    ? "bg-emerald-600"
                    : isAllSubmittedAwaitingReview
                      ? "bg-slate-600"
                      : "bg-obsidian"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-6 sm:px-6">
        {isAllValidated && (
          <div className="rounded-md border border-emerald-300/80 bg-emerald-50/75 p-5 shadow-2xs">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
              <div>
                <h2 className="font-display text-base font-bold text-emerald-950">
                  Dossiê 100% Homologado e Enviado ao Escritório!
                </h2>
                <p className="mt-1 text-sm text-emerald-800">
                  Sua documentação passou por todas as conferências de nitidez, integridade, titularidade e validade. Você não precisa enviar nada no WhatsApp.
                </p>
              </div>
            </div>
          </div>
        )}

        {isAllSubmittedAwaitingReview && (
          <div className="rounded-md border border-zinc-300 bg-zinc-100 p-5 shadow-2xs">
            <div className="flex items-start gap-3">
              <Eye className="mt-0.5 h-6 w-6 shrink-0 text-slate-700" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Documentos Enviados — {assistedCount} item(ns) em Revisão Assistida
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  Você enviou um PDF escaneado sem camada de texto. Ele já foi aprovado na conferência óptica de nitidez e está na fila rápida do analista para confirmação.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Simulador rápido de 1 clique */}
        <TestSamplePicker
          samples={samples}
          items={checklist.items}
          onInjectSample={handleInjectSample}
        />

        {/* Lista de Slots Inteligentes */}
        <div className="space-y-4">
          {checklist.items.map((item) => (
            <SmartDocumentSlot
              key={item.rule.id}
              item={item}
              busy={busyRuleId === item.rule.id}
              feedback={feedbackByRule[item.rule.id] || null}
              onSelectFile={handleFileSubmission}
            />
          ))}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Validação óptica HTML5 Canvas + Auditoria determinística SHA-256
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            {checklist.blocked_attempts_count} erro(s) prevenido(s) neste envio
          </span>
        </footer>
      </main>
    </div>
  );
}
