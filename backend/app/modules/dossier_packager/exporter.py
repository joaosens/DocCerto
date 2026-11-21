"""Empacotador de Dossiê .ZIP com renomeação canônica e Certificado PDF de Conformidade."""

from __future__ import annotations

import datetime
import json
import zipfile
from io import BytesIO
from pathlib import Path

from fpdf import FPDF

from app.config import get_settings
from app.models.entities import (
    CollectionRequest,
    PlaybookTemplate,
    RequirementRule,
    SubmittedItem,
    ValidationAttemptLog,
)
from app.modules.pdf_inspector.br_validators import format_tax_id


def _safe_latin1(text: str) -> str:
    cleaned = (
        (text or "")
        .replace("—", "-")
        .replace("–", "-")
        .replace("•", "*")
        .replace("“", '"')
        .replace("”", '"')
        .replace("’", "'")
    )
    return cleaned.encode("latin-1", "replace").decode("latin-1")


def _describe_item_metrics(item: SubmittedItem | None) -> str:
    if item is None or item.status == "MISSING":
        return "Pendente"
    if item.purged_at is not None:
        return "[EXPURGADO LGPD] SHA preservado"
    if item.status == "PENDING_ASSISTED_REVIEW":
        if item.sharpness_score is not None:
            return f"Rev.Assistida | Nit:{item.sharpness_score}"
        return "Revisao Assistida"

    parts: list[str] = []
    if item.sharpness_score is not None:
        parts.append(f"Nitidez:{item.sharpness_score}")
    if item.brightness_score is not None:
        parts.append(f"Luz:{item.brightness_score}/255")
    if item.detected_tax_id:
        parts.append("Doc:OK")
    if item.detected_doc_date:
        parts.append(f"Data:{item.detected_doc_date}")
    if not parts:
        parts.append(f"{item.page_count} pag(s) OK")
    return " | ".join(parts)


def build_conformity_certificate_pdf(
    request: CollectionRequest,
    template: PlaybookTemplate,
    rules_and_items: list[tuple[RequirementRule, SubmittedItem | None]],
    logs: list[ValidationAttemptLog],
) -> bytes:
    """Gera em memória o 00_CERTIFICADO_CONFORMIDADE.pdf via fpdf2."""
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    # Cabeçalho institucional
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(10, 10, 190, 26, style="F")
    pdf.set_xy(14, 14)
    pdf.set_font("Helvetica", style="B", size=14)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, _safe_latin1("DOCCERTO - CERTIFICADO DE CONFORMIDADE E AUDITORIA"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", size=9)
    pdf.set_text_color(167, 243, 208)
    lgpd_tag = "  |  [EXPURGADO LGPD]" if request.files_purged_at is not None else ""
    pdf.cell(
        0,
        6,
        _safe_latin1(
            f"Protocolo: {request.protocol_code}  |  Pre-Validacao Deterministica Zero-Cobranca  |  Status: {request.status}{lgpd_tag}"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Metadados do cliente e pacote
    pdf.set_xy(10, 42)
    pdf.set_text_color(15, 23, 42)
    pdf.set_fill_color(248, 250, 252)
    pdf.set_draw_color(226, 232, 240)
    box_height = 38 if request.files_purged_at is not None else 32
    pdf.rect(10, 42, 190, box_height, style="FD")

    issued_at = datetime.datetime.now(datetime.timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
    meta_rows = [
        f"Cliente / Titular: {request.client_name}",
        f"CPF / CNPJ Validado (Mod-11): {format_tax_id(request.target_tax_id)} ({request.target_tax_id})",
        f"Checklist / Playbook: {template.name} [{template.sector}]",
        f"Contato: {request.client_email_or_phone}   |   Emissao do Dossie: {issued_at}",
    ]
    if request.files_purged_at is not None:
        purged_str = request.files_purged_at.strftime("%d/%m/%Y %H:%M UTC")
        meta_rows.append(
            f"[EXPURGADO LGPD] Binarios removidos em {purged_str}; hashes SHA-256 preservados para auditoria."
        )

    pdf.set_xy(14, 45)
    pdf.set_font("Helvetica", size=9.5)
    for row in meta_rows:
        pdf.cell(0, 6.2, _safe_latin1(row), new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(14)

    # Resumo operacional (Radar Zero-Cobrança)
    saved_minutes = request.blocked_attempts_count * get_settings().SAVED_MINUTES_PER_BLOCKED_ATTEMPT
    radar_y = 42 + box_height + 5
    pdf.set_xy(10, radar_y)
    pdf.set_fill_color(238, 242, 255)
    pdf.set_draw_color(199, 210, 254)
    pdf.rect(10, radar_y, 190, 18, style="FD")
    pdf.set_xy(14, radar_y + 3)
    pdf.set_font("Helvetica", style="B", size=10)
    pdf.set_text_color(49, 46, 129)
    pdf.cell(0, 6, _safe_latin1("EFICIENCIA OPERACIONAL - RADAR ZERO-COBRANCA"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_x(14)
    pdf.set_font("Helvetica", size=9)
    pdf.cell(
        0,
        6,
        _safe_latin1(
            f"Envios defeituosos barrados automaticamente no portal: {request.blocked_attempts_count} tentativa(s)   |   "
            f"Tempo de analista economizado (estimado): {saved_minutes} minutos"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Tabela de Documentos Auditados
    table_y = radar_y + 24
    pdf.set_xy(10, table_y)
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", style="B", size=11)
    pdf.cell(0, 7, _safe_latin1("1. Documentos Homologados no Dossie"), new_x="LMARGIN", new_y="NEXT")

    col_widths = [12, 68, 14, 56, 40]
    headers = ["Ord", "Arquivo Padronizado", "Pags", "Score / Validacao", "SHA-256 (Prefixo)"]

    pdf.set_fill_color(241, 245, 249)
    pdf.set_draw_color(203, 213, 225)
    pdf.set_font("Helvetica", style="B", size=8)
    for w, header in zip(col_widths, headers):
        pdf.cell(w, 7, _safe_latin1(header), border=1, fill=True)
    pdf.ln()

    pdf.set_font("Helvetica", size=7.8)
    for rule, item in rules_and_items:
        canonical = item.canonical_filename if item and item.canonical_filename else f"{rule.sort_order:02d}_{rule.code} (PENDENTE)"
        pages_str = str(item.page_count) if item and item.page_count else "-"
        metrics_str = _describe_item_metrics(item)
        sha_short = (item.file_sha256[:18] + "...") if item and item.file_sha256 else "-"

        pdf.cell(col_widths[0], 7, _safe_latin1(f"{rule.sort_order:02d}"), border=1)
        pdf.cell(col_widths[1], 7, _safe_latin1(canonical[:38]), border=1)
        pdf.cell(col_widths[2], 7, _safe_latin1(pages_str), border=1)
        pdf.cell(col_widths[3], 7, _safe_latin1(metrics_str[:34]), border=1)
        pdf.cell(col_widths[4], 7, _safe_latin1(sha_short), border=1)
        pdf.ln()

    # Hashes SHA-256 integrais
    pdf.ln(5)
    pdf.set_font("Helvetica", style="B", size=10.5)
    pdf.cell(0, 7, _safe_latin1("2. Registro Criptografico Integral (SHA-256)"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Courier", size=7.2)
    for rule, item in rules_and_items:
        if item and item.file_sha256 and (item.status in {"VALIDATED", "PENDING_ASSISTED_REVIEW"} or item.purged_at is not None):
            purge_suffix = " [EXPURGADO LGPD]" if item.purged_at is not None else ""
            fname = item.canonical_filename or f"{rule.sort_order:02d}_{rule.code}"
            line = f"{fname}{purge_suffix}: {item.file_sha256}"
        else:
            line = f"{rule.sort_order:02d}_{rule.code}: NAO ENTREGUE"
        pdf.multi_cell(0, 4.8, _safe_latin1(line), new_x="LMARGIN", new_y="NEXT")

    # Histórico resumido de tentativas barradas
    rejected_logs = [log for log in logs if not log.passed]
    pdf.ln(5)
    pdf.set_font("Helvetica", style="B", size=10.5)
    pdf.cell(0, 7, _safe_latin1("3. Auditoria de Bloqueios Automaticos (Antes da Mesa do Analista)"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=8.5)
    if not rejected_logs:
        pdf.cell(0, 6, _safe_latin1("Nenhuma tentativa invalida registrada nesta coleta."), new_x="LMARGIN", new_y="NEXT")
    else:
        for log in rejected_logs[:12]:
            ts = log.attempted_at.strftime("%d/%m %H:%M")
            try:
                metrics = json.loads(log.measured_metrics_json or "{}")
            except Exception:
                metrics = {}
            metric_hint = ""
            if "sharpness_score" in metrics:
                metric_hint = f" [nitidez={metrics['sharpness_score']}]"
            elif "brightness_score" in metrics:
                metric_hint = f" [luz={metrics['brightness_score']}]"
            entry = f"[{ts}] {log.attempted_filename} -> BLOQUEADO ({log.rejection_code}){metric_hint}: {log.rejection_reason_ptbr}"
            pdf.multi_cell(0, 5.2, _safe_latin1(entry), new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


def build_dossier_zip(
    request: CollectionRequest,
    template: PlaybookTemplate,
    rules_and_items: list[tuple[RequirementRule, SubmittedItem | None]],
    logs: list[ValidationAttemptLog],
) -> bytes:
    """Empacota Certificado de Conformidade + arquivos renomeados não expurgados em .ZIP em memória."""
    cert_bytes = build_conformity_certificate_pdf(request, template, rules_and_items, logs)

    zip_buffer = BytesIO()
    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("00_CERTIFICADO_CONFORMIDADE.pdf", cert_bytes)

        for rule, item in rules_and_items:
            if (
                item is None
                or item.purged_at is not None
                or item.status != "VALIDATED"
                or not item.stored_path
            ):
                continue
            disk_path = Path(item.stored_path)
            if not disk_path.exists() or not disk_path.is_file():
                continue
            ext = disk_path.suffix or (".pdf" if item.mime_type == "application/pdf" else ".jpg")
            arcname = item.canonical_filename or f"{rule.sort_order:02d}_{rule.code}_{request.target_tax_id}{ext}"
            zf.writestr(arcname, disk_path.read_bytes())

    return zip_buffer.getvalue()
