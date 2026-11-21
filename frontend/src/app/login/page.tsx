"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, FileCheck2, KeyRound, Lock, ShieldAlert, Sparkles } from "lucide-react";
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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-emerald-400 shadow-sm">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            DocCerto B2B
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Portal multi-tenant de coleta guiada, revisão assistida e governança LGPD
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          {/* Botão Demo em 1 Clique */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={demoLoadingSlug !== null || loading}
              onClick={() => void handleDemoLogin("exata-contabil")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {demoLoadingSlug === "exata-contabil"
                ? "Entrando na Demo..."
                : "Entrar na Demo em 1 Clique"}
            </button>

            <button
              type="button"
              disabled={demoLoadingSlug !== null || loading}
              onClick={() => void handleDemoLogin("horizonte-imoveis")}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100 disabled:opacity-60"
            >
              <Building2 className="h-4 w-4" />
              {demoLoadingSlug === "horizonte-imoveis"
                ? "Carregando Tenant 2..."
                : "Testar Tenant 2 Isolado (Horizonte Gestão Imobiliária)"}
            </button>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              ou entre com suas credenciais
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                E-mail corporativo
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@doccerto.com.br"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Senha
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || demoLoadingSlug !== null}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {loading ? "Autenticando..." : "Entrar no Painel"}
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Credenciais de Demonstração
            </div>
            <p className="mt-1 font-mono">
              Tenant 1: demo@doccerto.com.br / demo123
            </p>
            <p className="font-mono">
              Tenant 2: admin@horizonte.com.br / demo123
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
