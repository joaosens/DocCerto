"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Layers, LayoutDashboard, PlusCircle, ShieldCheck } from "lucide-react";
import {
  DashboardLayout,
  type DashboardNavItem,
} from "@/components/DashboardLayout";
import { clearStoredAuth, getStoredAuth, type AuthSession } from "@/lib/api";

export const VIEW_MODE_EVENT = "doccerto-view-mode";

export function setLandingPreviewMode(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (enabled) {
    window.sessionStorage.setItem("doccerto_view_mode", "landing");
  } else {
    window.sessionStorage.removeItem("doccerto_view_mode");
  }
  window.dispatchEvent(new Event(VIEW_MODE_EVENT));
}

export function getLandingPreviewMode(): boolean {
  if (typeof window === "undefined") return false;
  const qs = new URLSearchParams(window.location.search);
  if (qs.get("view") === "landing") return true;
  return window.sessionStorage.getItem("doccerto_view_mode") === "landing";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isBypassedRoute =
    pathname?.startsWith("/c/") ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/signup");
  const isHomeRoute = pathname === "/";

  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [landingPreview, setLandingPreview] = useState(false);

  useEffect(() => {
    const syncState = () => {
      const stored = getStoredAuth();
      setAuth(stored);
      setLandingPreview(getLandingPreviewMode());
      setCheckedAuth(true);

      if (!isBypassedRoute && !isHomeRoute && !stored) {
        router.replace("/login");
      }
    };

    syncState();
    window.addEventListener("doccerto-auth-changed", syncState);
    window.addEventListener(VIEW_MODE_EVENT, syncState);
    window.addEventListener("storage", syncState);
    return () => {
      window.removeEventListener("doccerto-auth-changed", syncState);
      window.removeEventListener(VIEW_MODE_EVENT, syncState);
      window.removeEventListener("storage", syncState);
    };
  }, [isBypassedRoute, isHomeRoute, pathname, router]);

  if (isBypassedRoute) {
    return <div className="min-h-screen">{children}</div>;
  }

  // Rota "/" exibe Landing Page B2B SSR para visitantes não autenticados
  // ou quando o analista escolhe visualizar a vitrine / simulador.
  if (isHomeRoute && (!checkedAuth || !auth || landingPreview)) {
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
    setLandingPreviewMode(false);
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
