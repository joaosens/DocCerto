import React from "react";
import { AlertCircle, Archive, CheckCircle2, Clock3, Eye } from "lucide-react";

const STATUS_CONFIG: Record<
  string,
  { label: string; classes: string; icon: React.ReactNode }
> = {
  READY_FOR_REVIEW: {
    label: "Pronto p/ Baixar",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  PENDING_ASSISTED_REVIEW: {
    label: "Revisão Assistida",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: <Eye className="h-3.5 w-3.5" />,
  },
  PENDING_CLIENT: {
    label: "Aguardando Cliente",
    classes: "bg-amber-50 text-amber-700 border-amber-200",
    icon: <Clock3 className="h-3.5 w-3.5" />,
  },
  COMPLETED_ARCHIVED: {
    label: "Concluído & Arquivado",
    classes: "bg-slate-100 text-slate-700 border-slate-200",
    icon: <Archive className="h-3.5 w-3.5" />,
  },
  VALIDATED: {
    label: "Homologado",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  MISSING: {
    label: "Pendente",
    classes: "bg-slate-100 text-slate-600 border-slate-200",
    icon: <AlertCircle className="h-3.5 w-3.5" />,
  },
};

const SECTOR_CONFIG: Record<string, { label: string; classes: string }> = {
  IMOBILIARIO: {
    label: "Imobiliário",
    classes: "bg-sky-50 text-sky-700 border-sky-200",
  },
  RH_ADMISSAO: {
    label: "RH / Admissão",
    classes: "bg-violet-50 text-violet-700 border-violet-200",
  },
  CONTABIL: {
    label: "Contábil",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  DESPACHANTE: {
    label: "Despachante",
    classes: "bg-teal-50 text-teal-700 border-teal-200",
  },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status,
    classes: "bg-slate-100 text-slate-700 border-slate-200",
    icon: null,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function SectorBadge({ sector }: { sector: string }) {
  const cfg = SECTOR_CONFIG[sector] || {
    label: sector,
    classes: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
