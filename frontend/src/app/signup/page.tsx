"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { demoLogin, signupTenantAccount, type TemplateSector } from "@/lib/api";
import { formatTaxIdInput, onlyDigits, validateCnpj } from "@/lib/br-docs";

export default function SignupPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [cnpjInput, setCnpjInput] = useState("");
  const [sector, setSector] = useState<TemplateSector>("RH_ADMISSAO");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cnpjDigits = onlyDigits(cnpjInput);
  const isCnpjValid = validateCnpj(cnpjDigits);
  const showCnpjFeedback = cnpjDigits.length === 14;

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isCnpjValid) {
      setError("Informe um CNPJ corporativo válido (14 dígitos no Módulo-11).");
      return;
    }

    setLoading(true);
    try {
      await signupTenantAccount({
        company_name: companyName.trim(),
        cnpj: cnpjDigits,
        sector,
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });
      router.push("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível provisionar o tenant agora."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await demoLogin("exata-contabil");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no acesso demo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      productName="DocCerto"
      productCode="DOC-04"
      moduleTag="TENANT PROVISIONING // SIGN-UP"
      eyebrow="ONBOARDING MULTI-TENANT B2B"
      title="Provisionar Tenant Isolado"
      subtitle="Crie o ambiente isolado da sua empresa ou escritório em segundos, já com playbook de validação pronto para gerar links."
      domain="doccerto.senslabs.com.br"
    >
      <div className="space-y-5">
        {/* Navegação de Conversão: Sign-In / Sign-Up */}
        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-steel/35 bg-obsidian p-1">
          <Link
            href="/login"
            className="flex items-center justify-center gap-1.5 rounded-sm px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium transition hover:bg-graphite hover:text-ice"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Entrar (Sign-in)
          </Link>
          <div className="flex items-center justify-center gap-1.5 rounded-sm bg-elevated px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-ice">
            <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
            Criar Tenant (Sign-up)
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSignup} className="space-y-3.5">
          <div>
            <label
              htmlFor="signup-company"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              Empresa / Escritório (Tenant)
            </label>
            <input
              id="signup-company"
              type="text"
              required
              minLength={2}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Atlas Recursos Humanos LTDA"
              className="mt-1 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="signup-cnpj"
                className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
              >
                CNPJ Corporativo
              </label>
              <input
                id="signup-cnpj"
                type="text"
                required
                value={cnpjInput}
                onChange={(e) => setCnpjInput(formatTaxIdInput(e.target.value))}
                placeholder="00.000.000/0000-00"
                className={`mt-1 w-full rounded-md border bg-obsidian px-3 py-2.5 font-mono text-xs text-ice placeholder:text-steel tabular-nums focus:outline-none ${
                  !showCnpjFeedback
                    ? "border-steel/45 focus:border-silver"
                    : isCnpjValid
                      ? "border-emerald-500/70"
                      : "border-rose-500/70"
                }`}
              />
              {showCnpjFeedback && (
                <p
                  className={`mt-1 flex items-center gap-1 font-mono text-[10px] ${
                    isCnpjValid ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {isCnpjValid ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      CNPJ válido (Módulo-11)
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3 w-3" />
                      Dígito verificador inválido
                    </>
                  )}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="signup-sector"
                className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
              >
                Operação Principal
              </label>
              <select
                id="signup-sector"
                value={sector}
                onChange={(e) => setSector(e.target.value as TemplateSector)}
                className="mt-1 w-full rounded-md border border-steel/45 bg-obsidian px-3 py-2.5 text-xs font-medium text-ice focus:border-silver focus:outline-none"
              >
                <option value="RH_ADMISSAO">RH / Admissão CLT</option>
                <option value="CONTABIL">Contábil &amp; Societário</option>
                <option value="IMOBILIARIO">Imobiliário &amp; Locação</option>
                <option value="DESPACHANTE">Despachante Documental</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-name"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              Seu Nome (Analista / Gestor)
            </label>
            <input
              id="signup-name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex.: Carla Oliveira"
              className="mt-1 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              E-mail Corporativo
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="analista@suaempresa.com.br"
              className="mt-1 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              Senha (mín. 6 caracteres)
            </label>
            <input
              id="signup-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-silver/30 bg-ice px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-obsidian transition hover:bg-silver disabled:opacity-60"
          >
            <Building2 className="h-4 w-4" />
            {loading ? "Provisionando Tenant Isolado..." : "Criar Tenant e Acessar Painel"}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleDemoLogin()}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-950/30 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-950/50 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Acesso Rápido: Entrar com Escritório Demo (1 Clique)
          </button>
        </form>

        <div className="rounded-md border border-steel/30 bg-obsidian/75 px-3.5 py-2.5 text-[11px] text-silver/80">
          <div className="flex items-center gap-1.5 font-mono font-semibold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Incluso no provisionamento automático
          </div>
          <p className="mt-1 text-silver/85">
            Banco lógico isolado por JWT, playbook de validação pronto (CNH/RG + Residência + Certidão) e política LGPD de 30 dias.
          </p>
        </div>

        <div className="flex items-center justify-between pt-1 text-xs">
          <Link
            href="/?view=landing"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] text-titanium hover:text-ice"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Simulador Onboarding Mágico
          </Link>
          <Link
            href="/login"
            className="font-mono text-[11px] font-semibold text-silver underline hover:text-ice"
          >
            Já tenho conta →
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
