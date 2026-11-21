"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Layers, Plus, PlusCircle, ShieldCheck, Trash2 } from "lucide-react";
import {
  createTemplate,
  fetchTemplates,
  type AllowedFormat,
  type PlaybookTemplate,
  type TemplateSector,
} from "@/lib/api";
import { SectorBadge } from "@/components/StatusBadge";

interface DraftRule {
  code: string;
  title: string;
  instructions: string;
  allowed_formats: AllowedFormat;
  min_pages: number;
  max_pages: number;
  min_sharpness_score: number;
  must_match_target_tax_id: boolean;
  allow_scanned_pdf_assisted_review: boolean;
  required_keywords_csv: string;
  max_age_days: string;
}

function emptyRule(index: number): DraftRule {
  return {
    code: `DOC_${String(index).padStart(2, "0")}`,
    title: "",
    instructions: "",
    allowed_formats: "PDF_OR_IMAGE",
    min_pages: 1,
    max_pages: 5,
    min_sharpness_score: 85,
    must_match_target_tax_id: false,
    allow_scanned_pdf_assisted_review: true,
    required_keywords_csv: "",
    max_age_days: "",
  };
}

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<PlaybookTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);

  const [name, setName] = useState("");
  const [sector, setSector] = useState<TemplateSector>("CONTABIL");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState<DraftRule[]>([emptyRule(1)]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchTemplates();
      setTemplates(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const updateRule = (idx: number, patch: Partial<DraftRule>) => {
    setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      await createTemplate({
        name,
        sector,
        description,
        rules: rules.map((r, idx) => ({
          code: r.code || `DOC_${idx + 1}`,
          title: r.title,
          instructions: r.instructions,
          sort_order: idx + 1,
          allowed_formats: r.allowed_formats,
          min_pages: r.min_pages,
          max_pages: r.max_pages,
          min_sharpness_score: r.min_sharpness_score,
          must_match_target_tax_id: r.must_match_target_tax_id,
          allow_scanned_pdf_assisted_review: r.allow_scanned_pdf_assisted_review,
          required_keywords_csv: r.required_keywords_csv.trim() || null,
          max_age_days: r.max_age_days ? Number(r.max_age_days) : null,
        })),
      });
      setName("");
      setDescription("");
      setRules([emptyRule(1)]);
      setShowEditor(false);
      setSuccessMsg("Template criado e publicado para geração de novos links.");
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar template.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Biblioteca de Templates & Regras Determinísticas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure checklists padronizados com validação de nitidez, criptografia, CPF/CNPJ, revisão assistida de PDFs escaneados e validade temporal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowEditor((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-md bg-obsidian px-4 py-2 text-sm font-semibold text-ice hover:bg-graphite"
        >
          <Plus className="h-4 w-4" />
          {showEditor ? "Fechar Editor" : "Criar Novo Template"}
        </button>
      </div>

      {successMsg && (
        <div className="rounded-md border border-emerald-300/80 bg-emerald-50/75 px-4 py-3 text-sm font-medium text-emerald-800">
          {successMsg}
        </div>
      )}

      {error && (
        <div className="rounded-md border border-rose-300/80 bg-rose-50/75 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {showEditor && (
        <form
          onSubmit={handleSaveTemplate}
          className="space-y-5 rounded-md border border-zinc-200 bg-white p-6 shadow-2xs"
        >
          <h2 className="font-display text-base font-bold text-slate-900">
            Novo Playbook de Documentos
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Nome do Template
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Ex.: Renovação Cadastral PJ"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-zinc-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Setor
              </label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value as TemplateSector)}
                className="mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-sm"
              >
                <option value="CONTABIL">Contábil</option>
                <option value="IMOBILIARIO">Imobiliário</option>
                <option value="RH_ADMISSAO">RH / Admissão</option>
                <option value="DESPACHANTE">Despachante</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Descrição do Checklist
            </label>
            <input
              type="text"
              placeholder="Descreva quando o time deve usar este playbook..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-zinc-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Documentos Exigidos ({rules.length})
              </span>
              <button
                type="button"
                onClick={() => setRules((prev) => [...prev, emptyRule(prev.length + 1)])}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-zinc-200"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Adicionar Documento
              </button>
            </div>

            {rules.map((rule, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-md border border-zinc-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Item #{idx + 1}</span>
                  {rules.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Código Canônico
                    </label>
                    <input
                      type="text"
                      required
                      value={rule.code}
                      onChange={(e) => updateRule(idx, { code: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Título do Documento
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Ex.: Contrato Social Consolidado"
                      value={rule.title}
                      onChange={(e) => updateRule(idx, { title: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Instruções para o Cliente
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    placeholder="Ex.: Envie o PDF completo sem senha..."
                    value={rule.instructions}
                    onChange={(e) => updateRule(idx, { instructions: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Formato
                    </label>
                    <select
                      value={rule.allowed_formats}
                      onChange={(e) =>
                        updateRule(idx, { allowed_formats: e.target.value as AllowedFormat })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="PDF_OR_IMAGE">PDF ou Imagem</option>
                      <option value="IMAGE_ONLY">Apenas Foto</option>
                      <option value="PDF_ONLY">Apenas PDF</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Nitidez Mín.
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={1000}
                      value={rule.min_sharpness_score}
                      onChange={(e) =>
                        updateRule(idx, { min_sharpness_score: Number(e.target.value) || 85 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Págs. Máx.
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={rule.max_pages}
                      onChange={(e) =>
                        updateRule(idx, { max_pages: Number(e.target.value) || 5 })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Validade (dias)
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Opcional"
                      value={rule.max_age_days}
                      onChange={(e) => updateRule(idx, { max_age_days: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>

                  <div className="flex flex-col justify-end gap-1 pb-0.5">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={rule.must_match_target_tax_id}
                        onChange={(e) =>
                          updateRule(idx, { must_match_target_tax_id: e.target.checked })
                        }
                        className="rounded border-slate-300"
                      />
                      Conferir CPF/CNPJ
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={rule.allow_scanned_pdf_assisted_review}
                        onChange={(e) =>
                          updateRule(idx, {
                            allow_scanned_pdf_assisted_review: e.target.checked,
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      Aceitar scan p/ revisão
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Palavras-chave obrigatórias (separadas por |, opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex.: CERTIDAO|NEGATIVA|DEBITOS"
                    value={rule.required_keywords_csv}
                    onChange={(e) =>
                      updateRule(idx, { required_keywords_csv: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-zinc-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-obsidian px-5 py-2 text-sm font-semibold text-ice hover:bg-graphite disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar Template"}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Templates */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {loading && templates.length === 0 ? (
          <div className="col-span-3 rounded-md border border-zinc-200 bg-white p-10 text-center text-sm text-slate-500">
            Carregando templates...
          </div>
        ) : (
          templates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-md border border-zinc-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-zinc-100 text-slate-700">
                      <Layers className="h-4 w-4" />
                    </div>
                    <SectorBadge sector={tpl.sector} />
                  </div>
                  <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                    {tpl.rules.length} regra(s)
                  </span>
                </div>

                <h3 className="mt-3 font-display text-base font-bold text-slate-900">{tpl.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {tpl.description}
                </p>

                <div className="mt-4 space-y-2">
                  {tpl.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-md border border-zinc-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {rule.sort_order}. {rule.title}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                        <span className="rounded-sm border border-zinc-200 bg-white px-1.5 py-0.5">
                          {rule.allowed_formats}
                        </span>
                        {rule.allowed_formats !== "PDF_ONLY" && (
                          <span className="rounded-sm border border-zinc-200 bg-white px-1.5 py-0.5">
                            Nitidez ≥ {rule.min_sharpness_score}
                          </span>
                        )}
                        {rule.must_match_target_tax_id && (
                          <span className="rounded-sm border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 text-slate-800">
                            CPF/CNPJ Mod-11
                          </span>
                        )}
                        {rule.max_age_days && (
                          <span className="rounded-sm border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-slate-700">
                            ≤ {rule.max_age_days} dias
                          </span>
                        )}
                        {rule.allow_scanned_pdf_assisted_review && rule.allowed_formats !== "IMAGE_ONLY" && (
                          <span className="rounded-sm border border-emerald-300/80 bg-emerald-50/75 px-1.5 py-0.5 text-emerald-800">
                            Revisão Assistida
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 border-t border-zinc-200 pt-4">
                <Link
                  href="/requests/new"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-zinc-300 bg-zinc-100/70 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-zinc-200/70"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  Usar Template em Nova Coleta
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
