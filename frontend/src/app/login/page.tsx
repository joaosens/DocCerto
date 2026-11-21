"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, KeyRound, Lock, ShieldAlert, Sparkles } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { demoLogin, loginWithPassword } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@doccerto.com.br");
  const [password, setPassword] = useState("demo123");
  const [loading, setLoading] = useState(false);
  const [demoLoadingSlug, setDemoLoadingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginWithPassword(email, password);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao autenticar.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (tenantSlug: string) => {
    setError(null);
    setDemoLoadingSlug(tenantSlug);
    try {
      await demoLogin(tenantSlug);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no acesso demo.");
    } finally {
      setDemoLoadingSlug(null);
    }
  };

  return (
    <AuthLayout
      productName="DocCerto"
      productCode="DOC-04"
      moduleTag="AUTH GATE // MULTI-TENANT"
      eyebrow="PORTAL DE ONBOARDING B2B"
      title="DocCerto B2B"
      subtitle="Acesso corporativo à plataforma multi-tenant de coleta guiada, revisão assistida e governança LGPD."
      domain="doccerto.senslabs.com.br"
    >
      <div className="space-y-5">
        {/* Botão Demo em 1 Clique */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={demoLoadingSlug !== null || loading}
            onClick={() => void handleDemoLogin("exata-contabil")}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-silver/30 bg-ice px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-obsidian transition hover:bg-silver disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {demoLoadingSlug === "exata-contabil"
              ? "Autenticando Sessão..."
              : "Entrar na Demo em 1 Clique"}
          </button>

          <button
            type="button"
            disabled={demoLoadingSlug !== null || loading}
            onClick={() => void handleDemoLogin("horizonte-imoveis")}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-steel/45 bg-obsidian/80 px-4 py-2.5 font-mono text-xs font-semibold text-silver transition hover:border-titanium hover:text-ice disabled:opacity-60"
          >
            <Building2 className="h-4 w-4 text-titanium" />
            {demoLoadingSlug === "horizonte-imoveis"
              ? "Carregando Tenant 2..."
              : "Testar Tenant 2 (Horizonte Imobiliária)"}
          </button>
        </div>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-steel/30" />
          <span className="mx-3 shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-steel">
            ou credenciais corporativas
          </span>
          <div className="flex-grow border-t border-steel/30" />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium">
              E-mail corporativo
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@doccerto.com.br"
              className="mt-1.5 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium">
              Senha de Acesso
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1.5 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading || demoLoadingSlug !== null}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-titanium/50 bg-elevated px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ice transition hover:border-ice hover:bg-zinc-700 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4 text-titanium" />
            {loading ? "Autenticando..." : "Entrar no Painel"}
          </button>
        </form>

        <div className="rounded-md border border-steel/30 bg-obsidian/75 px-3.5 py-3 text-[11px] text-silver/80">
          <div className="flex items-center gap-1.5 font-mono font-semibold uppercase tracking-wider text-titanium">
            <Lock className="h-3.5 w-3.5 text-emerald-400/80" />
            Credenciais de Demonstração
          </div>
          <p className="mt-1.5 font-mono text-silver">
            Tenant 1: demo@doccerto.com.br / demo123
          </p>
          <p className="font-mono text-silver/80">
            Tenant 2: admin@horizonte.com.br / demo123
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}
