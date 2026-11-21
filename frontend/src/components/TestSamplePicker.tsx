"use client";

import React, { useState } from "react";
import {
  Beaker,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type { SampleDocInfo, SubmittedItemWithRule } from "@/lib/api";

interface TestSamplePickerProps {
  samples: SampleDocInfo[];
  items: SubmittedItemWithRule[];
  onInjectSample: (ruleId: number, filename: string) => Promise<void>;
}

export function TestSamplePicker({
  samples,
  items,
  onInjectSample,
}: TestSamplePickerProps) {
  const [open, setOpen] = useState(true);
  const [selectedRuleId, setSelectedRuleId] = useState<number>(items[0]?.rule.id || 0);
  const [busyFilename, setBusyFilename] = useState<string | null>(null);

  if (samples.length === 0 || items.length === 0) return null;

  const resolveTargetRuleId = (sample: SampleDocInfo): number => {
    if (sample.recommended_rule_code) {
      const exact = items.find((i) => i.rule.code === sample.recommended_rule_code);
      if (exact) return exact.rule.id;
    }
    if (sample.filename.endsWith(".jpg")) {
      const imgRule = items.find(
        (i) => i.rule.allowed_formats === "IMAGE_ONLY" || i.rule.allowed_formats === "PDF_OR_IMAGE"
      );
      if (imgRule) return imgRule.rule.id;
    }
    if (sample.filename.endsWith(".pdf")) {
      const pdfRule = items.find(
        (i) => i.rule.allowed_formats === "PDF_ONLY" || i.rule.allowed_formats === "PDF_OR_IMAGE"
      );
      if (pdfRule) return pdfRule.rule.id;
    }
    return selectedRuleId || items[0].rule.id;
  };

  const handleClick = async (sample: SampleDocInfo) => {
    const targetRuleId = resolveTargetRuleId(sample);
    setSelectedRuleId(targetRuleId);
    setBusyFilename(sample.filename);
    try {
      await onInjectSample(targetRuleId, sample.filename);
    } finally {
      setBusyFilename(null);
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Beaker className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-900">
              Modo Demonstração: Testar Validador com 1 Clique
            </p>
            <p className="text-xs text-indigo-700">
              Injeta arquivos reais (borrado, escuro, com senha, vencido, outro CPF, PDF escaneado e válidos) direto nos slots abaixo
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-indigo-700" />
        ) : (
          <ChevronDown className="h-4 w-4 text-indigo-700" />
        )}
      </button>

      {open && (
        <div className="border-t border-indigo-200/70 px-4 py-3">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-indigo-900">
            <span className="font-medium">Slot alvo automático por tipo de arquivo, ou selecione manualmente:</span>
            <select
              value={selectedRuleId}
              onChange={(e) => setSelectedRuleId(Number(e.target.value))}
              className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {items.map((item) => (
                <option key={item.rule.id} value={item.rule.id}>
                  {item.rule.sort_order}. {item.rule.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {samples.map((sample) => {
              const isAssisted = sample.expected_outcome === "SCANNED_PDF_ASSISTED_REVIEW";
              const isValid = sample.kind === "VALID";
              const isBusy = busyFilename === sample.filename;
              return (
                <button
                  key={sample.filename}
                  type="button"
                  disabled={busyFilename !== null}
                  onClick={() => handleClick(sample)}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition ${
                    isAssisted
                      ? "border-indigo-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40"
                      : isValid
                        ? "border-emerald-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/40"
                        : "border-rose-200 bg-white hover:border-rose-400 hover:bg-rose-50/40"
                  } disabled:opacity-60`}
                >
                  <div className="mt-0.5 shrink-0">
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                    ) : isAssisted ? (
                      <Eye className="h-4 w-4 text-indigo-600" />
                    ) : isValid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-rose-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {sample.label}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          isAssisted
                            ? "bg-indigo-100 text-indigo-700"
                            : isValid
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {isAssisted ? "REVISÃO" : sample.expected_outcome}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      {sample.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
