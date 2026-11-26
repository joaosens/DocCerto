"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { demoLogin, type AuthSession } from "@/lib/api";
import { InteractiveOnboardingPreview } from "@/components/InteractiveOnboardingPreview";
import {
  MultiTenantVaultSvg,
  OpticalQualityIllustrationSvg,
  StandardizedDossierFolderSvg,
} from "@/components/OnboardingSvgIllustrations";

interface LandingPageViewProps {
  activeSession: AuthSession | null;
  onEnterDashboard?: () => void;
}

function SensLabsBrandMark() {
  const uid = useId().replace(/:/g, "");
  const lightId = `sl-landing-light-${uid}`;
  const shadeId = `sl-landing-shade-${uid}`;

  return (
    <svg viewBox="0 0 100 100" fill="none" className="h-6 w-6 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={lightId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fafafa" />
          <stop offset="35%" stopColor="#e4e4e7" />
          <stop offset="65%" stopColor="#a1a1aa" />
          <stop offset="100%" stopColor="#e4e4e7" />
        </linearGradient>
        <linearGradient id={shadeId} x1="88" y1="12" x2="14" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e4e4e7" />
          <stop offset="50%" stopColor="#a1a1aa" />
          <stop offset="100%" stopColor="#d4d4d8" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M49 8L13 28.8V45.4L44.2 63.4V74.8L13 56.8V71.2L50 92.6L87 71.2V42.8L76.6 48.8V65.2L55.8 77.2V68.6L49 72.5V60.2L23.4 45.4V34.8L41.8 24.2V45.4L49 49.5V8ZM25.2 35.8L34.6 41.2V30.4L25.2 35.8Z"
        fill={`url(#${lightId})`}
      />
      <path d="M55.8 11.9L66.2 17.9V62.4L55.8 68.4V11.9Z" fill={`url(#${shadeId})`} />
    </svg>
  );
}

export function LandingPageView({
  activeSession,
  onEnterDashboard,
}: LandingPageViewProps) {
  const [demoLoading, setDemoLoading] = useState(false);

  const handleQuickDemo = async () => {
    setDemoLoading(true);
    try {
      await demoLogin("exata-contabil");
      if (onEnterDashboard) {
        onEnterDashboard();
      }
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="relative isolate min-h-screen bg-obsidian text-ice">
      {/* Blueprint Grid & Ambient Sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-blueprint-grid bg-[length:36px_36px] opacity-95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(228,228,231,0.09),transparent_58%)]"
      />

      {/* Navbar Industrial Sens Labs */}
      <header className="sticky top-0 z-40 border-b border-steel/30 bg-obsidian/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-steel/45 bg-graphite">
              <SensLabsBrandMark />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-[0.12em] text-ice">
                  DOCCERTO
                </span>
                <span className="hidden rounded-sm border border-steel/35 bg-graphite px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-silver sm:inline-block">
                  SENS LABS // DOC-04
                </span>
              </div>
              <p className="hidden font-mono text-[10px] uppercase tracking-wider text-titanium sm:block">
                Coleta Guiada &amp; Multi-Tenant B2B Onboarding
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-5 text-xs font-medium text-silver lg:flex">
            <a href="#onboarding-magico" className="hover:text-ice">
              Onboarding Mágico
            </a>
            <a href="#arquitetura-svg" className="hover:text-ice">
              Motor &amp; Segurança
            </a>
            <a href="#qa-dp" className="hover:text-ice">
              Para Departamento Pessoal
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {activeSession ? (
              <button
                type="button"
                onClick={onEnterDashboard}
                className="inline-flex items-center gap-1.5 rounded-md bg-ice px-3.5 py-2 text-xs font-bold text-obsidian transition hover:bg-silver"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Ir para Painel ({activeSession.tenant.name})
              </button>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-md border border-steel/45 bg-graphite px-3 py-2 text-xs font-semibold text-silver transition hover:border-ice hover:text-ice"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Entrar
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 rounded-md bg-ice px-3.5 py-2 text-xs font-bold text-obsidian transition hover:bg-silver"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Criar Conta B2B
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:px-6 sm:py-14">
        {/* Hero B2B */}
        <section className="space-y-8">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-sm border border-steel/40 bg-graphite px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-silver">
              <span className="inline-block h-2 w-2 rounded-sm bg-emerald-400" />
              ZERO COBRANÇA NO WHATSAPP • VALIDAÇÃO NO NAVEGADOR
            </span>

            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ice sm:text-5xl">
              Coleta guiada de documentos que{" "}
              <span className="text-silver underline decoration-emerald-400/70 decoration-2 underline-offset-8">
                barra CNH borrada e PDF com senha
              </span>{" "}
              antes de chegar ao seu DP
            </h1>

            <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-silver/80 sm:text-lg">
              Pare de perder horas cobrando foto tremida no WhatsApp. O{" "}
              <strong className="text-ice">DocCerto</strong> entrega um portal sem login para o cliente ou candidato, valida nitidez, vencimento e CPF/CNPJ instantaneamente e organiza tudo em dossiês{" "}
              <code className="rounded-sm bg-graphite px-1.5 py-0.5 font-mono text-sm text-emerald-300">
                .ZIP
              </code>{" "}
              com certificado{" "}
              <code className="rounded-sm bg-graphite px-1.5 py-0.5 font-mono text-sm text-silver">
                SHA-256
              </code>
              .
            </p>

            {/* CTAs Principais do Hero */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#onboarding-magico"
                className="inline-flex items-center gap-2 rounded-md bg-ice px-5 py-3 text-sm font-bold text-obsidian shadow-lg transition hover:bg-silver"
              >
                <Sparkles className="h-4 w-4" />
                Simular Onboarding Mágico Abaixo
              </a>

              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-950/50 px-5 py-3 text-sm font-bold text-emerald-200 transition hover:bg-emerald-900/60"
              >
                <Building2 className="h-4 w-4 text-emerald-400" />
                Criar Meu Tenant Isolado
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-md border border-steel/50 bg-graphite px-5 py-3 text-sm font-semibold text-ice transition hover:border-silver"
              >
                <KeyRound className="h-4 w-4 text-titanium" />
                Acessar Painel B2B
              </Link>

              {!activeSession && (
                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={() => void handleQuickDemo()}
                  className="inline-flex items-center gap-2 rounded-md border border-emerald-500/40 bg-obsidian px-4 py-3 text-sm font-semibold text-emerald-300 transition hover:bg-graphite disabled:opacity-60"
                >
                  {demoLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {demoLoading ? "Abrindo Painel..." : "Testar Painel Demo (1 Clique)"}
                </button>
              )}
            </div>
          </div>

          {/* A Estrela da Home: Preview Interativo Split-Screen */}
          <InteractiveOnboardingPreview />
        </section>

        {/* Seção Arquitetura & Ilustrações SVG Nativas */}
        <section id="arquitetura-svg" className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-steel/30 pb-4">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-400">
                ENGENHARIA DETERMINÍSTICA // SEM CUSTO DE TOKEN LLM
              </span>
              <h2 className="mt-1.5 font-display text-2xl font-bold text-ice sm:text-3xl">
                Três barreiras físicas e criptográficas para zerar o retrabalho
              </h2>
            </div>
            <span className="font-mono text-xs text-titanium">
              Vetores SVG Nativos • 0 KB de imagens externas pesadas
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <article className="flex flex-col justify-between rounded-md border border-steel/35 bg-graphite p-5">
              <div>
                <div className="overflow-hidden rounded-sm border border-steel/30">
                  <OpticalQualityIllustrationSvg />
                </div>
                <span className="mt-4 inline-block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  01 // VALIDAÇÃO DE DOCUMENTOS POR IA &amp; ÓPTICA
                </span>
                <h3 className="mt-1 font-display text-lg font-bold text-ice">
                  Nitidez Laplaciana &amp; Exposição no Browser
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-silver/80">
                  Calcula a variância do kernel Laplaciano 3×3 e a luminância ITU-R BT.601 em HTML5{" "}
                  <code className="font-mono text-xs text-ice">&lt;canvas&gt;</code> antes do upload, barrando fotos tremidas, escuras ou com reflexo de flash em menos de 300ms.
                </p>
              </div>
              <div className="mt-4 border-t border-steel/25 pt-3 font-mono text-[11px] text-titanium">
                Dupla barreira: HTML5 Canvas + NumPy no servidor
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-md border border-steel/35 bg-graphite p-5">
              <div>
                <div className="overflow-hidden rounded-sm border border-steel/30">
                  <MultiTenantVaultSvg />
                </div>
                <span className="mt-4 inline-block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  02 // MULTI-TENANT B2B ONBOARDING &amp; LGPD
                </span>
                <h3 className="mt-1 font-display text-lg font-bold text-ice">
                  Cofre Multi-Tenant Isolado &amp; Expurgo LGPD
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-silver/80">
                  Cada empresa, contabilidade ou imobiliária opera em tenant estritamente isolado por JWT, com retenção configurável e expurgo automático de binários preservando o hash SHA-256.
                </p>
              </div>
              <div className="mt-4 border-t border-steel/25 pt-3 font-mono text-[11px] text-titanium">
                Zero vazamento cross-tenant • Retenção auditável
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-md border border-steel/35 bg-graphite p-5">
              <div>
                <div className="overflow-hidden rounded-sm border border-steel/30">
                  <StandardizedDossierFolderSvg />
                </div>
                <span className="mt-4 inline-block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  03 // ORGANIZAÇÃO EM PASTAS &amp; CERTIFICADO
                </span>
                <h3 className="mt-1 font-display text-lg font-bold text-ice">
                  Dossiê Renomeado .ZIP + Certificado PDF
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-silver/80">
                  Chega de arquivos chamados <code className="font-mono text-xs text-rose-300">IMG_8492.jpg</code>. Baixe um pacote{" "}
                  <code className="font-mono text-xs text-emerald-300">.ZIP</code> com nomenclatura corporativa padronizada e o{" "}
                  <code className="font-mono text-xs text-ice">00_CERTIFICADO_CONFORMIDADE.pdf</code>.
                </p>
              </div>
              <div className="mt-4 border-t border-steel/25 pt-3 font-mono text-[11px] text-titanium">
                Pronto para importar direto na folha ou ERP
              </div>
            </article>
          </div>
        </section>

        {/* Seção DP / Contabilidade / Imobiliária (Antes vs Depois) */}
        <section
          id="qa-dp"
          className="rounded-md border border-steel/40 bg-graphite p-6 sm:p-8"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-steel/40 bg-obsidian px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-silver">
                <FileCheck2 className="h-3.5 w-3.5 text-emerald-400" />
                FEITO PARA QUEM ODEIA COBRAR NO WHATSAPP
              </span>
              <h2 className="font-display text-2xl font-bold text-ice sm:text-3xl">
                Fluxo de Admissão e Onboarding sem idas e vindas
              </h2>
              <p className="text-sm leading-relaxed text-silver/80">
                Quando um candidato manda foto da CNH no escuro ou a conta de luz de 2022, o{" "}
                <strong className="text-ice">DocCerto</strong> recusa na hora, ensina em linguagem simples como tirar uma foto nítida e só notifica o seu time quando o pacote atinge 100% de conformidade.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-md bg-ice px-4 py-2.5 text-xs font-bold text-obsidian transition hover:bg-silver"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Provisionar Tenant Isolado
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-md border border-steel/50 bg-obsidian px-4 py-2.5 text-xs font-semibold text-ice transition hover:border-ice"
                >
                  Entrar com Conta Existente
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-md border border-rose-500/35 bg-obsidian p-5">
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  SEM DOCCERTO // PROCESSO MANUAL
                </p>
                <ul className="mt-3 space-y-2.5 text-xs text-silver/85">
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 font-mono text-rose-400">[x]</span>
                    Candidato envia CNH borrada e PDF do banco com senha pelo WhatsApp
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 font-mono text-rose-400">[x]</span>
                    Analista de DP abre arquivo por arquivo e perde 8 minutos cobrando reenvio
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 font-mono text-rose-400">[x]</span>
                    Arquivos soltos sem padrão e risco LGPD no histórico do celular
                  </li>
                </ul>
              </div>

              <div className="rounded-md border border-emerald-500/40 bg-obsidian p-5">
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  COM DOCCERTO // ZERO-COBRANÇA
                </p>
                <ul className="mt-3 space-y-2.5 text-xs text-silver/90">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Validador barra CNH ilegível e fatura vencida em 142ms direto no celular do cliente
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Analista só recebe notificação com dossiê 100% homologado (READY_FOR_REVIEW)
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    Download em 1 clique do .ZIP renomeado + expurgo automático LGPD
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Técnico */}
      <footer className="border-t border-steel/25 bg-obsidian/90 py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 font-mono text-[11px] text-steel sm:px-6">
          <span>
            SENS LABS SOFTWARE HOUSE // doccerto.senslabs.com.br • ARQUITETURA DETERMINÍSTICA
          </span>
          <div className="flex flex-wrap items-center gap-4 text-silver/80">
            <Link href="/login" className="hover:text-ice">
              Login Corporativo
            </Link>
            <Link href="/signup" className="hover:text-ice">
              Criar Tenant B2B
            </Link>
            <a href="#onboarding-magico" className="hover:text-ice">
              Simulador Onboarding Mágico
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
