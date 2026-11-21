"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  createCollectionRequest,
  fetchTemplates,
  type CollectionRequestSummary,
  type PlaybookTemplate,
} from "@/lib/api";
import { formatTaxIdInput, onlyDigits, validateTaxId } from "@/lib/br-docs";
import { SectorBadge } from "@/components/StatusBadge";

export default function NewCollectionRequestPage() {
  const [templates, setTemplates] = useState<PlaybookTemplate[]>([]);
  const [templateId, setTemplateId] = useState<number>(0);
  const [clientName, setClientName] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [taxIdInput, setTaxIdInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CollectionRequestSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const list = await fetchTemplates();
        setTemplates(list);
        if (list.length > 0) setTemplateId(list[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Falha ao carregar templates.");
      }
    })();
  }, []);

  const taxValidation = validateTaxId(taxIdInput);
  const taxDigits = onlyDigits(taxIdInput);
  const showTaxFeedback = taxDigits.length >= 11;
  const selectedTemplate = templates.find((t) => t.id === templateId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!taxValidation.valid) {
      setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido no Módulo-11.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await createCollectionRequest({
        template_id: templateId,
        client_name: clientName,
        client_email_or_phone: clientContact,
        target_tax_id: taxValidation.digits,
      });
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar link.");
    } finally {
      setSubmitting(false);
    }
  };

  const portalUrl =
    created && typeof window !== "undefined"
      ? `${window.location.origin}/c/${created.public_token}`
      : created
        ? `/c/${created.public_token}`
        : "";

  const handleCopy = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o Painel
        </Link>
      </div>

      {created ? (
        <div className="rounded-md border border-emerald-300/80 bg-white p-6 shadow-2xs sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Link Único de Coleta Gerado!
              </h1>
              <p className="text-sm text-slate-600">
                Protocolo <span className="font-mono font-semibold">{created.protocol_code}</span> ·{" "}
                {created.client_name} (<span className="font-mono">{created.target_tax_id_formatted}</span>)
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-md border border-zinc-200 bg-zinc-100/70 p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Link Seguro Sem Senha para o Cliente
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={portalUrl}
                className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-slate-800"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-3.5 py-2 text-xs font-semibold text-ice hover:bg-graphite"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copiado!" : "Copiar Link"}
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/c/${created.public_token}`}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir e Testar Portal do Cliente
            </Link>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Olá ${created.client_name}! Envie seus documentos com conferência automática por este link: ${portalUrl}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-md border border-emerald-300/80 bg-emerald-50/75 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar via WhatsApp
            </a>
            <Link
              href={`/requests/${created.id}`}
              className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-zinc-100"
            >
              Ver Painel do Analista
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-md border border-zinc-200 bg-white p-6 shadow-2xs lg:col-span-3"
          >
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Gerar Novo Link de Coleta Guiada
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Vincule o checklist ao CPF ou CNPJ esperado para ativar a conferência automática de titularidade.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-rose-300/80 bg-rose-50/75 px-4 py-3 text-sm text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Template de Checklist
              </label>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(Number(e.target.value))}
                required
                className="mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-obsidian focus:outline-none"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.rules.length} documento(s))
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Nome Completo ou Razão Social
              </label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="Ex.: Mariana Costa Albuquerque"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-zinc-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-obsidian focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  CPF ou CNPJ do Titular (Módulo-11 em tempo real)
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTaxIdInput("529.982.247-25")}
                    className="font-mono text-[11px] font-semibold text-slate-700 hover:underline"
                  >
                    Usar CPF Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxIdInput("11.222.333/0001-81")}
                    className="font-mono text-[11px] font-semibold text-slate-700 hover:underline"
                  >
                    Usar CNPJ Demo
                  </button>
                </div>
              </div>
              <input
                type="text"
                required
                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                value={taxIdInput}
                onChange={(e) => setTaxIdInput(formatTaxIdInput(e.target.value))}
                className={`mt-1.5 w-full rounded-md border px-3.5 py-2.5 font-mono text-sm tabular-nums focus:outline-none ${
                  !showTaxFeedback
                    ? "border-zinc-300 focus:border-obsidian"
                    : taxValidation.valid
                      ? "border-emerald-400 bg-emerald-50/40 text-emerald-900"
                      : "border-rose-400 bg-rose-50/40 text-rose-900"
                }`}
              />
              {showTaxFeedback && (
                <p
                  className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium ${
                    taxValidation.valid ? "text-emerald-800" : "text-rose-700"
                  }`}
                >
                  {taxValidation.valid ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {taxValidation.type} válido matematicamente (Módulo-11)
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Dígito verificador inválido — revise o CPF ou CNPJ digitado
                    </>
                  )}
                </p>
              )}
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                WhatsApp ou E-mail de Contato
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Ex.: (11) 99812-4410 ou cliente@empresa.com.br"
                value={clientContact}
                onChange={(e) => setClientContact(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-zinc-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-obsidian focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !taxValidation.valid}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-obsidian px-4 py-3 text-sm font-semibold text-ice transition hover:bg-graphite disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Gerando Link Seguro..." : "Gerar Link Único de Coleta"}
            </button>
          </form>

          {/* Preview do Template Selecionado */}
          <div className="rounded-md border border-zinc-200 bg-white p-5 shadow-2xs lg:col-span-2">
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-4 w-4 text-slate-700" />
              Regras que serão exigidas
            </div>
            {selectedTemplate ? (
              <div className="mt-3 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {selectedTemplate.name}
                    </h2>
                    <SectorBadge sector={selectedTemplate.sector} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {selectedTemplate.description}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {selectedTemplate.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-md border border-zinc-200 bg-slate-50 p-3"
                    >
                      <p className="text-xs font-semibold text-slate-900">
                        {rule.sort_order}. {rule.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px] font-medium text-slate-600">
                        <span className="rounded-sm border border-zinc-200 bg-white px-1.5 py-0.5">
                          {rule.allowed_formats}
                        </span>
                        {rule.allowed_formats !== "PDF_ONLY" && (
                          <span className="rounded-sm border border-zinc-200 bg-white px-1.5 py-0.5 tabular-nums">
                            Nitidez ≥ {rule.min_sharpness_score}
                          </span>
                        )}
                        {rule.must_match_target_tax_id && (
                          <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 text-slate-800">
                            Confere CPF/CNPJ
                          </span>
                        )}
                        {rule.max_age_days && (
                          <span className="rounded-sm border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-slate-700 tabular-nums">
                            Máx. {rule.max_age_days} dias
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Carregando regras...</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
