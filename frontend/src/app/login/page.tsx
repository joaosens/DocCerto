"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  KeyRound,
  Lock,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { demoLogin, loginWithPassword } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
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
      moduleTag="AUTH GATE // MULTI-TENANT SIGN-IN"
      eyebrow="PORTAL DE ONBOARDING B2B"
      title="Entrar no DocCerto B2B"
      subtitle="Acesse o painel de coletas do seu escritório com isolamento multi-tenant, auditoria SHA-256 e governança LGPD."
      domain="doccerto.senslabs.com.br"
    >
      <div className="space-y-5">
        {/* Navegação de Conversão: Sign-In / Sign-Up */}
        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-steel/35 bg-obsidian p-1">
          <div className="flex items-center justify-center gap-1.5 rounded-sm bg-elevated px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-ice">
            <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
            Entrar (Sign-in)
          </div>
          <Link
            href="/signup"
            className="flex items-center justify-center gap-1.5 rounded-sm px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium transition hover:bg-graphite hover:text-ice"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Criar Tenant (Sign-up)
          </Link>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              E-mail corporativo
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="analista@suaempresa.com.br"
              className="mt-1.5 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-titanium"
            >
              Senha de Acesso
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha"
              className="mt-1.5 w-full rounded-md border border-steel/45 bg-obsidian px-3.5 py-2.5 text-sm text-ice placeholder:text-steel focus:border-silver focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-silver/30 bg-ice px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-obsidian transition hover:bg-silver disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? "Autenticando..." : "Entrar no Painel de Coletas"}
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

        <div className="rounded-md border border-steel/30 bg-obsidian/75 px-3.5 py-3 text-[11px] text-silver/80">
          <div className="flex items-center gap-1.5 font-mono font-semibold uppercase tracking-wider text-emerald-300">
            <Lock className="h-3.5 w-3.5" />
            Acesso Multi-Tenant Isolado
          </div>
          <p className="mt-1 text-silver/80">
            Cada sessão JWT é vinculada exclusivamente ao seu escritório (tenant), garantindo isolamento total de dados e políticas LGPD.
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
            href="/signup"
            className="font-mono text-[11px] font-semibold text-silver underline hover:text-ice"
          >
            Criar novo tenant →
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
