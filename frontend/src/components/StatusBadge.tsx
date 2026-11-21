import React from "react";
import { AlertCircle, Archive, CheckCircle2, Clock3, Eye } from "lucide-react";

const STATUS_CONFIG: Record<
  string,
  { label: string; classes: string; icon: React.ReactNode }
> = {
  READY_FOR_REVIEW: {
    label: "Pronto p/ Baixar",
    classes: "border-emerald-300/80 bg-emerald-50/75 text-emerald-800",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  PENDING_ASSISTED_REVIEW: {
    label: "Revisão Assistida",
    classes: "border-slate-300 bg-zinc-100 text-slate-800",
    icon: <Eye className="h-3.5 w-3.5" />,
  },
  PENDING_CLIENT: {
    label: "Aguardando Cliente",
    classes: "border-amber-300/80 bg-amber-50/75 text-amber-800",
    icon: <Clock3 className="h-3.5 w-3.5" />,
  },
  COMPLETED_ARCHIVED: {
    label: "Concluído & Arquivado",
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
    icon: <Archive className="h-3.5 w-3.5" />,
  },
  VALIDATED: {
    label: "Homologado",
    classes: "border-emerald-300/80 bg-emerald-50/75 text-emerald-800",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  MISSING: {
    label: "Pendente",
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
    icon: <AlertCircle className="h-3.5 w-3.5" />,
  },
};

const SECTOR_CONFIG: Record<string, { label: string; classes: string }> = {
  IMOBILIARIO: {
    label: "Imobiliário",
    classes: "border-slate-300 bg-slate-100/80 text-slate-700",
  },
  RH_ADMISSAO: {
    label: "RH / Admissão",
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
  },
  CONTABIL: {
    label: "Contábil",
    classes: "border-slate-300 bg-slate-100/80 text-slate-700",
  },
  DESPACHANTE: {
    label: "Despachante",
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
  },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status,
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
    icon: null,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium ${cfg.classes}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function SectorBadge({ sector }: { sector: string }) {
  const cfg = SECTOR_CONFIG[sector] || {
    label: sector,
    classes: "border-zinc-300 bg-zinc-100 text-zinc-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
