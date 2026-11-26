"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  fetchSampleDocAsFile,
  fetchSampleDocs,
  type PublicPortalChecklist,
  type SampleDocInfo,
} from "@/lib/api";

interface TestSamplePickerProps {
  checklist: PublicPortalChecklist;
  busy: boolean;
  onInjectFile: (ruleId: number, file: File) => Promise<void>;
}

function resolveTargetRuleId(
  checklist: PublicPortalChecklist,
  sample: SampleDocInfo
): number | null {
  const items = checklist.items;
  if (items.length === 0) return null;

  if (sample.recommended_rule_code) {
    const exact = items.find((i) => i.rule.code === sample.recommended_rule_code);
    if (exact) return exact.rule.id;
  }

  const isPdf = sample.filename.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    const imgRule = items.find((i) => i.rule.allowed_formats !== "PDF_ONLY");
    if (imgRule) return imgRule.rule.id;
  } else {
    if (sample.filename.includes("certidao")) {
      const certRule =
        items.find((i) => i.rule.code.includes("CERTIDAO") || i.rule.code.includes("CND")) ||
        items.find((i) => i.rule.allowed_formats !== "IMAGE_ONLY");
      if (certRule) return certRule.rule.id;
    }
    const pdfRule = items.find((i) => i.rule.allowed_formats !== "IMAGE_ONLY");
    if (pdfRule) return pdfRule.rule.id;
  }

  return items[0].rule.id;
}

export function TestSamplePicker({
  checklist,
  busy,
  onInjectFile,
}: TestSamplePickerProps) {
  const [expanded, setExpanded] = useState(false);
  const [samples, setSamples] = useState<SampleDocInfo[]>([]);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const list = await fetchSampleDocs();
        if (active) setSamples(list);
      } catch {
        // ignore if offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (samples.length === 0) return null;

  const invalidSamples = samples.filter((s) => s.kind === "INVALID");
  const validSamples = samples.filter((s) => s.kind === "VALID");

  const handleTestSingle = async (sample: SampleDocInfo) => {
    const ruleId = resolveTargetRuleId(checklist, sample);
    if (!ruleId) return;
    setErrorMsg(null);
    setRunningKey(sample.filename);
    try {
      const file = await fetchSampleDocAsFile(sample, checklist.public_token, ruleId);
      const slotEl = document.getElementById(`slot-rule-${ruleId}`);
      if (slotEl) {
        slotEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      await onInjectFile(ruleId, file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao testar amostra.");
    } finally {
      setRunningKey(null);
    }
  };

  const handleCompleteAllValid = async () => {
    setErrorMsg(null);
    setRunningKey("__ALL_VALID__");
    try {
      for (const item of checklist.items) {
        if (item.status === "VALIDATED") continue;
        const preferred =
          item.rule.allowed_formats === "IMAGE_ONLY"
            ? samples.find((s) => s.filename === "rg_nitido_valido.jpg")
            : item.rule.code.includes("CND") || item.rule.code.includes("CERTIDAO")
              ? samples.find((s) => s.filename === "certidao_negativa_valida.pdf")
              : samples.find((s) => s.filename === "comprovante_residencia_valido.pdf");
        if (!preferred) continue;
        const file = await fetchSampleDocAsFile(
          preferred,
          checklist.public_token,
          item.rule.id
        );
        await onInjectFile(item.rule.id, file);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao preencher pacote válido.");
    } finally {
      setRunningKey(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-md border border-steel/35 bg-obsidian text-ice shadow-md">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-graphite"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-sm border border-emerald-500/40 bg-emerald-950/50 text-emerald-400">
            <FlaskConical className="h-3.5 w-3.5" />
          </div>
          <div>
            <p className="font-mono text-xs font-bold text-ice">
              Modo Demonstração: Testar Validador com 1 Clique
            </p>
            <p className="text-[11px] text-titanium">
              Injete arquivos reais (borrados, escuros, PDF com senha, vencido ou válidos) direto nos slots abaixo
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-titanium" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-titanium" />
        )}
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-steel/30 bg-graphite/90 p-4">
          {errorMsg && (
            <div className="rounded-md border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
              1. Testar Bloqueios Automáticos (Erros Interceptados pelo Portal)
            </p>
            <div className="flex flex-wrap gap-2">
              {invalidSamples.map((sample) => {
                const isRunning = runningKey === sample.filename;
                return (
                  <button
                    key={sample.filename}
                    type="button"
                    disabled={busy || runningKey !== null}
                    onClick={() => void handleTestSingle(sample)}
                    title={sample.description}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-rose-500/40 bg-obsidian px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition hover:border-rose-400 hover:bg-rose-950/40 disabled:opacity-50"
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                    )}
                    {sample.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              2. Testar Documentos Válidos &amp; Revisão Assistida
            </p>
            <div className="flex flex-wrap gap-2">
              {validSamples.map((sample) => {
                const isRunning = runningKey === sample.filename;
                return (
                  <button
                    key={sample.filename}
                    type="button"
                    disabled={busy || runningKey !== null}
                    onClick={() => void handleTestSingle(sample)}
                    title={sample.description}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-500/40 bg-obsidian px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400 hover:bg-emerald-950/40 disabled:opacity-50"
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    {sample.label}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={busy || runningKey !== null}
                onClick={() => void handleCompleteAllValid()}
                className="inline-flex items-center gap-1.5 rounded-sm bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-600 disabled:opacity-50"
              >
                {runningKey === "__ALL_VALID__" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Preencher e Homologar Todos Válidos (1 Clique)
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
