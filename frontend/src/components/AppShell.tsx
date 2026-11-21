"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Layers, LayoutDashboard, PlusCircle, ShieldCheck } from "lucide-react";
import {
  DashboardLayout,
  type DashboardNavItem,
} from "@/components/DashboardLayout";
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
    return <div className="min-h-screen">{children}</div>;
  }

  if (!checkedAuth || !auth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 font-mono text-xs uppercase tracking-wider text-slate-500">
        Verificando sessão segura...
      </div>
    );
  }

  const handleLogout = () => {
    clearStoredAuth();
    setAuth(null);
    router.replace("/login");
  };

  const navItems: DashboardNavItem[] = [
    { href: "/", label: "Painel de Coletas", icon: LayoutDashboard },
    { href: "/templates", label: "Templates & Regras", icon: Layers },
    { href: "/lgpd", label: "LGPD & Expurgo", icon: ShieldCheck },
    {
      href: "/requests/new",
      label: "Novo Link de Coleta",
      icon: PlusCircle,
      primary: true,
    },
  ];

  const activeItem = navItems.find((item) =>
    item.href === "/"
      ? pathname === "/" ||
        (pathname?.startsWith("/requests/") && pathname !== "/requests/new")
      : pathname?.startsWith(item.href)
  );

  return (
    <DashboardLayout
      productName="DocCerto"
      productCode="DOC-04 // ONBOARDING ENGINE"
      productTagline="Coleta B2B Zero-Cobrança"
      tenantName={auth.tenant.name}
      userLabel={auth.user.full_name}
      navItems={navItems}
      activeHref={activeItem?.href ?? "/"}
      onLogout={handleLogout}
      footerLeft="DocCerto • Coleta B2B Zero-Cobrança e Pré-Validação Óptica/Estrutural Determinística"
      footerRight="SENS LABS // LGPD & SHA-256 AUDITABLE"
    >
      {children}
    </DashboardLayout>
  );
}
