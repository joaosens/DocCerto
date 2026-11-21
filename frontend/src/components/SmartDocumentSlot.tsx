"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import type { SubmittedItemWithRule } from "@/lib/api";
import { formatBytes } from "@/lib/br-docs";

export interface SlotFeedback {
  type: "error" | "success" | "scanning" | "assisted";
  source: "browser" | "server";
  code: string;
  message: string;
  metrics?: Record<string, unknown>;
}

interface SmartDocumentSlotProps {
  item: SubmittedItemWithRule;
  busy: boolean;
  feedback?: SlotFeedback | null;
  onSelectFile: (ruleId: number, file: File) => Promise<void>;
}

const HOW_TO_FIX_TIPS: Record<string, string> = {
  IMAGE_BLURRY:
    "Como resolver em 10 segundos: apoie o documento sobre uma mesa firme, toque na tela para focar o texto e tire a foto sem mexer o celular.",
  IMAGE_TOO_DARK:
    "Como resolver em 10 segundos: vá para um local bem iluminado ou acenda a luz do ambiente evitando fazer sombra com o celular.",
  IMAGE_OVEREXPOSED:
    "Como resolver em 10 segundos: desligue o flash direto ou incline levemente o documento para remover o reflexo branco do plástico.",
  LOW_RESOLUTION:
    "Como resolver em 10 segundos: aproxime a câmera até o documento preencher quase toda a tela e evite prints minúsculos de conversa.",
  PDF_PASSWORD_PROTECTED:
    "Como resolver em 10 segundos: abra o PDF digitando sua senha, clique em Imprimir > Salvar como PDF e envie o novo arquivo desbloqueado.",
  PDF_EMPTY_OR_UNREADABLE:
    "Como resolver em 10 segundos: o arquivo PDF está em branco ou sem página legível. Baixe novamente o PDF original ou gere um novo arquivo nítido.",
  SCANNED_PDF_NO_TEXT_LAYER:
    "Como resolver em 10 segundos: este item exige o PDF digital original (baixado do site/app do emissor), não uma foto salva dentro de PDF.",
  ANALYST_REJECTED_SCAN:
    "Como resolver em 10 segundos: o analista revisou o documento escaneado e solicitou reenvio. Envie o PDF digital original ou uma versão mais legível.",
  DOCUMENT_EXPIRED:
    "Como resolver em 10 segundos: baixe a via ou fatura mais recente direto do aplicativo/portal emissor (dentro do prazo exigido).",
  TAX_ID_MISMATCH:
    "Como resolver em 10 segundos: confira se você selecionou o arquivo emitido especificamente para o CPF/CNPJ do titular desta solicitação.",
  MISSING_REQUIRED_KEYWORDS:
    "Como resolver em 10 segundos: verifique se não selecionou outro documento por engano e envie o PDF oficial solicitado neste item.",
  INVALID_PAGE_COUNT:
    "Como resolver em 10 segundos: envie o documento completo sem páginas extras em branco ou fora do intervalo permitido.",
  INVALID_FILE_SIGNATURE:
    "Como resolver em 10 segundos: confira se este campo pede Foto (JPG/PNG) ou PDF digital original e envie o formato correto.",
};

export function SmartDocumentSlot({
  item,
  busy,
  feedback,
  onSelectFile,
}: SmartDocumentSlotProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const { rule } = item;
  const isValidated = item.status === "VALIDATED";
  const isAssistedReview = item.status === "PENDING_ASSISTED_REVIEW";
  const hasSubmittedFile = isValidated || isAssistedReview;

  const acceptAttr =
    rule.allowed_formats === "IMAGE_ONLY"
      ? "image/jpeg,image/png,.jpg,.jpeg,.png"
      : rule.allowed_formats === "PDF_ONLY"
        ? "application/pdf,.pdf"
        : "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";

  const formatLabel =
    rule.allowed_formats === "IMAGE_ONLY"
      ? "Foto JPG ou PNG"
      : rule.allowed_formats === "PDF_ONLY"
        ? "PDF Digital"
        : "PDF, JPG ou PNG";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await onSelectFile(rule.id, file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || busy) return;
    await onSelectFile(rule.id, file);
  };

  return (
    <div
      id={`slot-rule-${rule.id}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-md border bg-white p-5 shadow-xs transition ${
        isValidated
          ? "border-emerald-300/90 ring-1 ring-emerald-100"
          : isAssistedReview
            ? "border-slate-400 ring-1 ring-zinc-200"
            : feedback?.type === "error"
              ? "border-rose-300/90 ring-1 ring-rose-100"
              : isDragging
                ? "border-obsidian bg-zinc-100/60"
                : "border-zinc-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-sm font-bold tabular-nums ${
              isValidated
                ? "border border-emerald-300 bg-emerald-50 text-emerald-800"
                : isAssistedReview
                  ? "border border-zinc-300 bg-zinc-100 text-slate-800"
                  : "bg-obsidian text-ice"
            }`}
          >
            {isValidated ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : isAssistedReview ? (
              <Eye className="h-4 w-4" />
            ) : (
              rule.sort_order
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900">{rule.title}</h3>
              <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                {formatLabel}
              </span>
              {rule.max_age_days && (
                <span className="rounded-sm border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                  Até {rule.max_age_days} dias
                </span>
              )}
              {rule.must_match_target_tax_id && (
                <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                  Confere CPF/CNPJ
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">{rule.instructions}</p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={acceptAttr}
          capture={rule.allowed_formats === "IMAGE_ONLY" ? "environment" : undefined}
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className={`inline-flex shrink-0 items-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
            hasSubmittedFile
              ? "border border-zinc-300 bg-white text-slate-700 hover:bg-zinc-100"
              : "bg-obsidian text-ice hover:bg-graphite"
          }`}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Validando...
            </>
          ) : hasSubmittedFile ? (
            <>
              <RefreshCw className="h-4 w-4" />
              Substituir arquivo
            </>
          ) : rule.allowed_formats === "IMAGE_ONLY" ? (
            <>
              <Camera className="h-4 w-4" />
              Tirar Foto / Enviar
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              Selecionar Arquivo
            </>
          )}
        </button>
      </div>

      {/* Status Homologado */}
      {isValidated && (
        <div className="mt-4 rounded-md border border-emerald-300/80 bg-emerald-50/75 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Documento homologado e aceito
            </div>
            <span className="font-mono text-xs font-medium text-emerald-800 tabular-nums">
              {item.original_filename} · {formatBytes(item.size_bytes)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] font-medium text-emerald-900 tabular-nums">
            {item.sharpness_score !== null && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5">
                Nitidez: {item.sharpness_score} (Ótima)
              </span>
            )}
            {item.brightness_score !== null && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5">
                Luminosidade: {item.brightness_score}/255
              </span>
            )}
            {item.page_count > 0 && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5">
                {item.page_count} página(s)
              </span>
            )}
            {item.detected_tax_id && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5">
                Titular conferido
              </span>
            )}
            {item.detected_doc_date && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5">
                Data: {item.detected_doc_date}
              </span>
            )}
            {item.file_sha256 && (
              <span className="rounded-sm border border-emerald-200 bg-white/85 px-2 py-0.5 font-mono">
                SHA-256: {item.file_sha256.slice(0, 12)}...
              </span>
            )}
          </div>
        </div>
      )}

      {/* Status Revisão Assistida (PDF Escaneado sem texto) */}
      {isAssistedReview && (
        <div className="mt-4 rounded-md border border-slate-300 bg-zinc-100/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Eye className="h-4 w-4 text-slate-700" />
              PDF escaneado aprovado na ótica — em Revisão Assistida pelo analista
            </div>
            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
              {item.original_filename} · {formatBytes(item.size_bytes)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700">
            Seu PDF não possui texto selecionável, mas passou no teste de nitidez e iluminação e foi encaminhado para conferência rápida do analista.
          </p>
          <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
            {item.sharpness_score !== null && (
              <span className="rounded-sm border border-zinc-300 bg-white px-2 py-0.5">
                Nitidez: {item.sharpness_score} (Aprovada)
              </span>
            )}
            {item.brightness_score !== null && (
              <span className="rounded-sm border border-zinc-300 bg-white px-2 py-0.5">
                Luminosidade: {item.brightness_score}/255
              </span>
            )}
            {item.page_count > 0 && (
              <span className="rounded-sm border border-zinc-300 bg-white px-2 py-0.5">
                {item.page_count} página(s)
              </span>
            )}
            {item.file_sha256 && (
              <span className="rounded-sm border border-zinc-300 bg-white px-2 py-0.5 font-mono">
                SHA-256: {item.file_sha256.slice(0, 12)}...
              </span>
            )}
          </div>
        </div>
      )}

      {/* Motivo se o analista recusou o scan anteriormente */}
      {item.status === "MISSING" && item.review_notes && !feedback && (
        <div className="mt-4 rounded-md border border-amber-300/80 bg-amber-50/75 p-3.5 text-xs text-amber-900">
          <p className="font-semibold">Solicitação de reenvio pelo analista:</p>
          <p className="mt-0.5">{item.review_notes}</p>
        </div>
      )}

      {/* Feedback de Leitura ou Reprovação Educativa */}
      {feedback?.type === "scanning" && (
        <div className="mt-4 flex items-center gap-2.5 rounded-md border border-zinc-300 bg-zinc-100 px-4 py-3 text-sm text-slate-800">
          <Sparkles className="h-4 w-4 animate-pulse" />
          {feedback.message}
        </div>
      )}

      {feedback?.type === "assisted" && (
        <div className="mt-4 flex items-center gap-2.5 rounded-md border border-zinc-300 bg-zinc-100 px-4 py-3 text-sm text-slate-900">
          <Eye className="h-4 w-4 text-slate-700" />
          {feedback.message}
        </div>
      )}

      {feedback?.type === "error" && (
        <div className="mt-4 rounded-md border border-rose-300/80 bg-rose-50/75 p-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-rose-900">
                  Arquivo recusado na pré-validação ({feedback.code})
                </p>
                <span className="rounded-sm border border-rose-300/70 bg-rose-100/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-800">
                  {feedback.source === "browser"
                    ? "Barrado instantaneamente no navegador"
                    : "Barrado pelo auditor do servidor"}
                </span>
              </div>
              <p className="mt-1 text-sm text-rose-800">{feedback.message}</p>
              {HOW_TO_FIX_TIPS[feedback.code] && (
                <p className="mt-2 rounded-md border border-rose-200 bg-white/90 px-3 py-2 text-xs font-medium text-rose-900">
                  {HOW_TO_FIX_TIPS[feedback.code]}
                </p>
              )}
              {feedback.metrics && (
                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] text-rose-800 tabular-nums">
                  {typeof feedback.metrics.sharpness_score === "number" && (
                    <span className="rounded-sm bg-rose-100/70 px-2 py-0.5">
                      Nitidez medida: {feedback.metrics.sharpness_score} (mín.{" "}
                      {String(feedback.metrics.min_sharpness_score ?? rule.min_sharpness_score)})
                    </span>
                  )}
                  {typeof feedback.metrics.brightness_score === "number" && (
                    <span className="rounded-sm bg-rose-100/70 px-2 py-0.5">
                      Luminosidade: {feedback.metrics.brightness_score}/255
                    </span>
                  )}
                  {typeof feedback.metrics.duration_ms === "number" && (
                    <span className="rounded-sm bg-rose-100/70 px-2 py-0.5">
                      Inspeção: {feedback.metrics.duration_ms} ms
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!hasSubmittedFile && !feedback && (
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <FileText className="h-3.5 w-3.5" />
          Arraste e solte o arquivo aqui ou clique no botão acima para validar na hora.
        </div>
      )}
    </div>
  );
}
