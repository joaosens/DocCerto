import React from "react";
import { CheckCircle2, Clock, Eye, ShieldAlert, Sparkles } from "lucide-react";
import type { ValidationAttemptLog } from "@/lib/api";
import { formatDateTimePtBr } from "@/lib/br-docs";

interface RejectionTelemetryCardProps {
  logs: ValidationAttemptLog[];
  blockedAttemptsCount: number;
}

const REJECTION_LABELS: Record<string, string> = {
  IMAGE_BLURRY: "Foto Borrada",
  IMAGE_TOO_DARK: "Foto Escura",
  IMAGE_OVEREXPOSED: "Flash Estourado",
  LOW_RESOLUTION: "Baixa Resolução",
  PDF_PASSWORD_PROTECTED: "PDF com Senha",
  PDF_EMPTY_OR_UNREADABLE: "PDF em Branco",
  SCANNED_PDF_NO_TEXT_LAYER: "PDF Sem Texto",
  SCANNED_PDF_ASSISTED_REVIEW: "PDF Escaneado (Revisão)",
  ANALYST_APPROVED_SCAN: "Aprovado pelo Analista",
  ANALYST_REJECTED_SCAN: "Recusado pelo Analista",
  INVALID_PAGE_COUNT: "Páginas Fora do Limite",
  TAX_ID_MISMATCH: "CPF/CNPJ Divergente",
  MISSING_REQUIRED_KEYWORDS: "Documento Incompatível",
  DOCUMENT_EXPIRED: "Documento Vencido",
  INVALID_FILE_SIGNATURE: "Arquivo Inválido",
  OK: "Homologado",
};

export function RejectionTelemetryCard({
  logs,
  blockedAttemptsCount,
}: RejectionTelemetryCardProps) {
  const rejectedLogs = logs.filter((l) => !l.passed);
  const savedMinutes = blockedAttemptsCount * 8;

  return (
    <div className="rounded-md border border-zinc-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-100/70 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-300 bg-white text-slate-800">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Radar Zero-Cobrança (Tentativas Barradas pelo Portal)
            </h2>
            <p className="text-xs text-slate-500">
              Arquivos inválidos interceptados e orientados automaticamente antes de chegar à sua mesa
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-sm border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-800 tabular-nums">
          <Sparkles className="h-3.5 w-3.5 text-slate-600" />
          {blockedAttemptsCount} bloqueio(s) · ~{savedMinutes} min poupados
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {logs.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            Nenhuma tentativa registrada ainda neste link de coleta.
          </div>
        ) : (
          logs.map((log) => {
            const isOk = log.passed;
            const isAssisted = log.rejection_code === "SCANNED_PDF_ASSISTED_REVIEW";
            const label = REJECTION_LABELS[log.rejection_code] || log.rejection_code;
            const metrics = log.measured_metrics || {};
            const metricBadges: string[] = [];
            if (typeof metrics.sharpness_score === "number") {
              metricBadges.push(`Nitidez: ${metrics.sharpness_score}`);
            }
            if (typeof metrics.brightness_score === "number") {
              metricBadges.push(`Luz: ${metrics.brightness_score}/255`);
            }
            if (typeof metrics.duration_ms === "number") {
              metricBadges.push(`${metrics.duration_ms} ms`);
            }
            if (typeof metrics.newest_date === "string") {
              metricBadges.push(`Data: ${metrics.newest_date}`);
            }

            return (
              <div
                key={log.id}
                className={`flex items-start gap-3 px-5 py-3.5 ${
                  isAssisted
                    ? "bg-zinc-100/50"
                    : isOk
                      ? "bg-emerald-50/30"
                      : "bg-white"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {isAssisted ? (
                    <Eye className="h-4 w-4 text-slate-700" />
                  ) : isOk ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-rose-700" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          isAssisted
                            ? "border-slate-300 bg-zinc-100 text-slate-800"
                            : isOk
                              ? "border-emerald-300/80 bg-emerald-50/75 text-emerald-800"
                              : "border-rose-300/80 bg-rose-50/75 text-rose-800"
                        }`}
                      >
                        {label}
                      </span>
                      <span className="truncate font-mono text-xs font-medium text-slate-800">
                        {log.attempted_filename}
                      </span>
                      <span className="text-xs text-slate-400">· {log.rule_title}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatDateTimePtBr(log.attempted_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {log.rejection_reason_ptbr}
                  </p>
                  {metricBadges.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {metricBadges.map((badge) => (
                        <span
                          key={badge}
                          className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums"
                        >
                          {badge}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {rejectedLogs.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-500">
          Total de {rejectedLogs.length} cobrança(s) manual(is) no WhatsApp evitadas nesta solicitação.
        </div>
      )}
    </div>
  );
}
