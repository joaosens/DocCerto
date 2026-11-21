"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  FolderArchive,
  KeyRound,
  Lock,
  MessageSquareOff,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { CnhOpticalScannerSvg } from "@/components/OnboardingSvgIllustrations";

type SimulationScenario = "blurry_expired" | "pdf_password" | "valid_sharp";

interface AuditEntry {
  id: number;
  time: string;
  filename: string;
  code: string;
  passed: boolean;
  summary: string;
}

export function InteractiveOnboardingPreview() {
  const [scenario, setScenario] = useState<SimulationScenario>("blurry_expired");
  const [phase, setPhase] = useState<"idle" | "scanning" | "rejected" | "approved">("idle");
  const [blockedCount, setBlockedCount] = useState<number>(0);
  const [savedMinutes, setSavedMinutes] = useState<number>(0);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);

  const runSimulation = (targetScenario: SimulationScenario) => {
    setScenario(targetScenario);
    setPhase("scanning");

    window.setTimeout(() => {
      const nowLabel = new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      if (targetScenario === "valid_sharp") {
        setPhase("approved");
        setAuditLogs((prev) => [
          {
            id: Date.now(),
            time: nowLabel,
            filename: "01_DOC_IDENTIDADE_CNH_VALIDA.jpg",
            code: "OK • NITIDEZ 418",
            passed: true,
            summary:
              "CNH nítida (score 418), CPF 529.982.247-25 conferido e validade vigente até 2030.",
          },
          ...prev,
        ]);
        return;
      }

      setPhase("rejected");
      setBlockedCount((prev) => prev + 1);
      setSavedMinutes((prev) => prev + 8);

      if (targetScenario === "pdf_password") {
        setAuditLogs((prev) => [
          {
            id: Date.now(),
            time: nowLabel,
            filename: "fatura_banco_bloqueada.pdf",
            code: "PDF_PASSWORD_PROTECTED",
            passed: false,
            summary:
              "PDF protegido por senha barrado antes do upload (0s do analista gastos).",
          },
          ...prev,
        ]);
      } else {
        setAuditLogs((prev) => [
          {
            id: Date.now(),
            time: nowLabel,
            filename: "cnh_celular_borrada_vencida.jpg",
            code: "IMAGE_BLURRY + EXPIRED",
            passed: false,
            summary:
              "CNH com nitidez 18.4 (< 85) e vencida em 14/05/2021 barrada no navegador em 142ms.",
          },
          ...prev,
        ]);
      }
    }, 320);
  };

  const resetPreview = () => {
    setPhase("idle");
    setScenario("blurry_expired");
    setBlockedCount(0);
    setSavedMinutes(0);
    setAuditLogs([]);
  };

  const cnhApproved = phase === "approved";
  const cnhRejected = phase === "rejected";

  return (
    <section
      id="onboarding-magico"
      aria-label="Preview Interativo Onboarding Mágico DocCerto"
      className="rounded-md border border-steel/40 bg-graphite/95 p-4 shadow-2xl sm:p-6"
    >
      {/* Barra Superior do Simulador Split-Screen */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-steel/30 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-400/40 bg-emerald-950/60 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3 w-3" />
              SIMULADOR AO VIVO // ONBOARDING MÁGICO
            </span>
            <span className="rounded-sm border border-steel/40 bg-obsidian px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-silver">
              CLIENT-SIDE &lt;300ms + BACKEND DETERMINÍSTICO
            </span>
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-ice sm:text-xl">
            Painel Dividido: O Candidato erra no upload, a IA barra na hora e o DP não é interrompido
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {auditLogs.length > 0 && (
            <button
              type="button"
              onClick={resetPreview}
              className="inline-flex items-center gap-1.5 rounded-md border border-steel/40 bg-elevated px-3 py-1.5 font-mono text-[11px] font-semibold text-titanium transition hover:text-ice"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reiniciar Simulação
            </button>
          )}
        </div>
      </div>

      {/* Split-Screen: Esquerda (Visão do Cliente) vs Direita (Visão da Empresa) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LADO ESQUERDO: VISÃO DO CLIENTE / CANDIDATO */}
        <div className="flex flex-col justify-between rounded-md border border-zinc-300 bg-slate-50 p-4 text-slate-900 sm:p-5 lg:col-span-6">
          <div>
            {/* Header da Visão do Cliente */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-sm bg-obsidian px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ice">
                  VISÃO DO CLIENTE
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Link Seguro • Zero Senha
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-300/80 bg-emerald-50/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                <Lock className="h-3 w-3" />
                /c/adm-clt-941a
              </span>
            </div>

            <div className="mt-3">
              <p className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                Candidato: Lucas Mendes · CPF ***.982.247-**
              </p>
              <h3 className="mt-0.5 font-display text-base font-bold text-slate-900">
                1. CNH ou Documento de Identidade (Frente e Verso)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Envie foto nítida e dentro da validade. O validador confere foco, iluminação e data antes do envio.
              </p>
            </div>

            {/* Ilustração SVG Nativa do Scanner CNH */}
            <div className="mt-3 overflow-hidden rounded-md border border-zinc-300 bg-obsidian">
              <CnhOpticalScannerSvg state={phase} />
            </div>

            {/* Seletor de Cenário de Simulação */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Arquivo simulado:
              </span>
              <button
                type="button"
                onClick={() => runSimulation("blurry_expired")}
                className={`rounded-sm border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  scenario === "blurry_expired"
                    ? "border-rose-400 bg-rose-50 text-rose-900"
                    : "border-zinc-300 bg-white text-slate-700 hover:bg-zinc-100"
                }`}
              >
                CNH Borrada + Vencida
              </button>
              <button
                type="button"
                onClick={() => runSimulation("pdf_password")}
                className={`rounded-sm border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  scenario === "pdf_password"
                    ? "border-amber-400 bg-amber-50 text-amber-900"
                    : "border-zinc-300 bg-white text-slate-700 hover:bg-zinc-100"
                }`}
              >
                PDF c/ Senha
              </button>
              <button
                type="button"
                onClick={() => runSimulation("valid_sharp")}
                className={`rounded-sm border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  scenario === "valid_sharp"
                    ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                    : "border-zinc-300 bg-white text-slate-700 hover:bg-zinc-100"
                }`}
              >
                CNH Nítida Válida
              </button>
            </div>

            {/* Botão Principal Requisitado: "Enviar CNH" */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={phase === "scanning"}
                onClick={() => runSimulation("blurry_expired")}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-obsidian px-4 py-3 text-sm font-bold text-ice shadow-xs transition hover:bg-graphite disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {phase === "scanning"
                  ? "Analisando nitidez e validade..."
                  : "Enviar CNH"}
              </button>
            </div>

            {/* Balão de IA Explicando o Erro Instantaneamente */}
            {phase === "scanning" && (
              <div className="mt-3.5 flex items-center gap-2.5 rounded-md border border-zinc-300 bg-zinc-100 px-3.5 py-3 text-xs font-medium text-slate-800">
                <Sparkles className="h-4 w-4 animate-pulse text-slate-700" />
                Executando convolução Laplaciana 3x3 e checagem de data no navegador...
              </div>
            )}

            {cnhRejected && (
              <div
                role="alert"
                className="relative mt-3.5 rounded-md border-2 border-rose-400 bg-rose-50/90 p-4 shadow-sm"
              >
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-rose-300 bg-white text-rose-700">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-900">
                        BALÃO DE IA // VALIDAÇÃO INSTANTÂNEA (142 MS)
                      </span>
                      <span className="rounded-sm border border-rose-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-800">
                        {scenario === "pdf_password"
                          ? "PDF_PASSWORD_PROTECTED"
                          : "IMAGE_BLURRY + DOCUMENT_EXPIRED"}
                      </span>
                    </div>

                    {scenario === "pdf_password" ? (
                      <>
                        <p className="mt-1.5 text-sm font-bold text-rose-950">
                          Este PDF exige senha para abrir — envio bloqueado antes de chegar ao DP.
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-rose-900">
                          <strong>Como corrigir agora:</strong> abra o PDF digitando sua senha, clique em{" "}
                          <em>Imprimir &gt; Salvar como PDF</em> e envie a cópia desbloqueada.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-1.5 text-sm font-bold text-rose-950">
                          Foto sem foco suficiente (nitidez 18.4 vs. mínimo 85.0) e CNH vencida em 14/05/2021.
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-rose-900">
                          <strong>Por que bloqueamos na hora:</strong> o DP recusaria esta imagem por ilegibilidade e validade expirada. Apoie uma CNH vigente em local iluminado e fotografe sem mexer o celular.
                        </p>
                      </>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => runSimulation("valid_sharp")}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        2º Passo: Reenviar CNH Nítida e Válida
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {cnhApproved && (
              <div className="mt-3.5 rounded-md border-2 border-emerald-400 bg-emerald-50/85 p-4">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-emerald-950">
                        CNH homologada e aceita em 118 ms!
                      </p>
                      <span className="rounded-sm border border-emerald-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 tabular-nums">
                        Nitidez: 418 • SHA-256 Gerado
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-emerald-900">
                      Documento renomeado automaticamente e anexado ao pacote de admissão sem nenhuma intervenção humana.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 font-mono text-[10px] text-slate-500">
            <span>HTML5 &lt;canvas&gt; Laplaciano • Zero custo de GPU/LLM</span>
            <span>Arquivo inválido nunca consome banda</span>
          </div>
        </div>

        {/* LADO DIREITO: VISÃO DA EMPRESA / ANALISTA DE DP */}
        <div className="flex flex-col justify-between rounded-md border border-zinc-300 bg-white p-4 text-slate-900 sm:p-5 lg:col-span-6">
          <div>
            {/* Header da Visão da Empresa */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-800">
                  VISÃO DA EMPRESA (DP / RH)
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-600">
                  COL-2026-0042
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-bold ${
                  cnhApproved
                    ? "border-emerald-300/80 bg-emerald-50/75 text-emerald-800"
                    : "border-amber-300/80 bg-amber-50/75 text-amber-800"
                }`}
              >
                {cnhApproved ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    READY_FOR_REVIEW (100%)
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" />
                    AGUARDANDO CLIENTE (2/3)
                  </>
                )}
              </span>
            </div>

            {/* Métricas de Economia do Analista */}
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              <div className="rounded-md border border-zinc-200 bg-zinc-100/80 p-3">
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Barrados Sozinhos
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {blockedCount}
                </p>
              </div>
              <div className="rounded-md border border-emerald-300/80 bg-emerald-50/60 p-3">
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                  Revisão Poupada
                </span>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-950 tabular-nums">
                  {savedMinutes} min
                </p>
              </div>
              <div className="rounded-md border border-zinc-200 bg-slate-50 p-3">
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Cobranças WhatsApp
                </span>
                <p className="mt-1 inline-flex items-center gap-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  <MessageSquareOff className="h-4 w-4 text-emerald-700" />0
                </p>
              </div>
            </div>

            {/* Checklist do Dossiê do Colaborador */}
            <div className="mt-3.5 space-y-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Dossiê de Admissão CLT (Renomeação Automática)
              </p>

              <div
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                  cnhApproved
                    ? "border-emerald-300/80 bg-emerald-50/60"
                    : cnhRejected
                      ? "border-rose-300/80 bg-rose-50/60"
                      : "border-zinc-200 bg-slate-50"
                }`}
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-900">
                    01_DOC_IDENTIDADE_52998224725.jpg
                  </span>
                  <p className="text-[11px] text-slate-600">
                    {cnhApproved
                      ? "Homologado • Nitidez 418 • SHA-256: 8f3a9c..."
                      : cnhRejected
                        ? "Tentativa ruim barrada no portal sem incomodar o analista"
                        : "Aguardando envio nítido do candidato"}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    cnhApproved
                      ? "border-emerald-300 bg-white text-emerald-800"
                      : cnhRejected
                        ? "border-rose-300 bg-white text-rose-800"
                        : "border-zinc-300 bg-white text-slate-600"
                  }`}
                >
                  {cnhApproved ? "VALIDATED" : cnhRejected ? "BLOCKED" : "MISSING"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-300/70 bg-emerald-50/40 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-900">
                    02_COMP_RESIDENCIA_52998224725.pdf
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Sem senha • Recência 12 dias • CPF conferido
                  </p>
                </div>
                <span className="shrink-0 rounded-sm border border-emerald-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                  VALIDATED
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-300/70 bg-emerald-50/40 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-900">
                    03_CERTIDAO_ESOCIAL_52998224725.pdf
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Palavras-chave confirmadas • SHA-256: 41c7b2...
                  </p>
                </div>
                <span className="shrink-0 rounded-sm border border-emerald-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                  VALIDATED
                </span>
              </div>
            </div>

            {/* Radar Zero-Cobrança em Tempo Real */}
            <div className="mt-3.5 rounded-md border border-zinc-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  <ShieldAlert className="h-3.5 w-3.5 text-slate-700" />
                  Radar Zero-Cobrança (Log do Analista)
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {auditLogs.length} evento(s)
                </span>
              </div>

              {auditLogs.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Clique em <strong>&ldquo;Enviar CNH&rdquo;</strong> ao lado para ver o portal barrar uma foto ruim e poupar a revisão manual do analista.
                </p>
              ) : (
                <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto pr-1">
                  {auditLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-sm border px-2.5 py-1.5 text-[11px] ${
                        entry.passed
                          ? "border-emerald-300/80 bg-emerald-50/75 text-emerald-950"
                          : "border-rose-300/80 bg-rose-50/75 text-rose-950"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold">
                        <span className="truncate">{entry.filename}</span>
                        <span>{entry.code}</span>
                      </div>
                      <p className="mt-0.5 leading-snug">{entry.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Caminho Óbvio para Provisionar Tenant Isolado Real */}
          <div className="mt-4 space-y-2.5 border-t border-zinc-200 pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-700">
                PRÓXIMO PASSO // OPERAR EM TENANT ISOLADO:
              </span>
              {cnhApproved && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  <Download className="h-3 w-3" />
                  Dossiê .ZIP Liberado
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-obsidian px-3.5 py-2.5 text-xs font-bold text-ice transition hover:bg-graphite"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Criar Meu Tenant Isolado
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs font-bold text-slate-900 transition hover:bg-zinc-200"
              >
                <KeyRound className="h-4 w-4 text-slate-700" />
                Entrar no Meu Escritório
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <FolderArchive className="h-3.5 w-3.5 text-slate-700" />
                Cada tenant possui banco lógico isolado, templates próprios e política LGPD.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Nota de Rodapé do Simulador */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-titanium">
        <span className="inline-flex items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          Motor completo (Pillow + NumPy + pypdf + fpdf2) ativo no painel corporativo
        </span>
        <span className="inline-flex items-center gap-1.5 text-silver">
          <FileWarning className="h-3.5 w-3.5 text-emerald-400" />
          Zero cobranças manuais no WhatsApp
        </span>
      </div>
    </section>
  );
}
