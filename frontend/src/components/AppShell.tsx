"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  FileCheck2,
  Layers,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  ShieldCheck,
} from "lucide-react";
import { clearStoredAuth, getStoredAuth, type AuthSession } from "@/lib/api";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isBypassedRoute =
    pathname?.startsWith("/c/") || pathname?.startsWith("/login");

  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);

  useEffect(() => {
    if (isBypassedRoute) {
      setCheckedAuth(true);
      return;
    }
    const stored = getStoredAuth();
    if (!stored) {
      setAuth(null);
      setCheckedAuth(true);
      router.replace("/login");
      return;
    }
    setAuth(stored);
    setCheckedAuth(true);
  }, [isBypassedRoute, pathname, router]);

  if (isBypassedRoute) {
    return <div className="min-h-screen bg-slate-50">{children}</div>;
  }

  if (!checkedAuth || !auth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Verificando sessão segura...
      </div>
    );
  }

  const handleLogout = () => {
    clearStoredAuth();
    setAuth(null);
    router.replace("/login");
  };

  const navItems = [
    { href: "/", label: "Painel de Coletas", icon: LayoutDashboard },
    { href: "/templates", label: "Templates & Regras", icon: Layers },
    { href: "/lgpd", label: "LGPD & Expurgo", icon: ShieldCheck },
    { href: "/requests/new", label: "Novo Link de Coleta", icon: PlusCircle },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-sm">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  DocCerto
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                  <Building2 className="h-3 w-3" />
                  {auth.tenant.name}
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                {auth.user.full_name} · Coleta B2B Zero-Cobrança
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/" ||
                    (pathname?.startsWith("/requests/") && pathname !== "/requests/new")
                  : pathname?.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                    item.href === "/requests/new"
                      ? "bg-slate-900 text-white hover:bg-slate-800"
                      : active
                        ? "bg-slate-100 text-slate-900"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden md:inline">{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={handleLogout}
              title="Sair da conta"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
