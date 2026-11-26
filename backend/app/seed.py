"""Seed automático multi-tenant (2 escritórios), templates B2B, solicitações e sample_docs."""

from __future__ import annotations

import datetime
import hashlib
import importlib.util
import json
from pathlib import Path
from typing import Any

from sqlmodel import Session, select

from app.config import REPO_ROOT, get_settings
from app.models.entities import (
    AnalystUser,
    CollectionRequest,
    PlaybookTemplate,
    RequirementRule,
    SubmittedItem,
    Tenant,
    ValidationAttemptLog,
    utcnow,
)
from app.modules.auth.security import hash_password
from app.modules.image_forensics.analyzer import analyze_image_bytes
from app.modules.lgpd.purge_service import run_lgpd_purge
from app.modules.pdf_inspector.br_validators import (
    DEMO_CLIENT_CPF,
    DEMO_COMPANY_CNPJ,
    OTHER_VALID_CPF,
)
from app.modules.pdf_inspector.pdf_reader import inspect_pdf_bytes

TENANT2_CNPJ = "45997418000153"

REQUIRED_SAMPLE_FILES = (
    "rg_nitido_valido.jpg",
    "rg_borrado_invalido.jpg",
    "rg_escuro_invalido.jpg",
    "comprovante_residencia_valido.pdf",
    "comprovante_vencido_2023.pdf",
    "fatura_protegida_senha.pdf",
    "certidao_outro_cpf.pdf",
    "certidao_negativa_valida.pdf",
    "scan_pdf_nitido_sem_texto.pdf",
    "scan_pdf_borrado_invalido.pdf",
)


def ensure_sample_docs(sample_dir: Path | None = None) -> dict[str, Path]:
    """Garante a existência de todos os arquivos determinísticos em sample_docs/."""
    target = sample_dir or get_settings().SAMPLE_DOCS_DIR
    all_exist = target.exists() and all((target / name).exists() for name in REQUIRED_SAMPLE_FILES)
    if all_exist:
        return {name: target / name for name in REQUIRED_SAMPLE_FILES}

    script_path = REPO_ROOT / "scripts" / "generate_test_docs.py"
    spec = importlib.util.spec_from_file_location("generate_test_docs", script_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Script de geração não encontrado em {script_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.generate_all_samples(target)


def _store_validated_sample(
    *,
    session: Session,
    storage_dir: Path,
    request: CollectionRequest,
    rule: RequirementRule,
    source_path: Path,
    validated_at: datetime.datetime,
) -> SubmittedItem:
    raw = source_path.read_bytes()
    sha256 = hashlib.sha256(raw).hexdigest()

    if source_path.suffix.lower() in {".jpg", ".jpeg", ".png"}:
        res = analyze_image_bytes(raw, min_sharpness_score=float(rule.min_sharpness_score))
        if not res.passed:
            raise RuntimeError(f"Sample válido falhou na validação: {source_path.name} -> {res.rejection_code}")
        ext = res.extension or source_path.suffix.lower()
        mime_type = res.mime_type or "image/jpeg"
        sharpness = int(round(res.sharpness_score or 0))
        brightness = int(round(res.brightness_score or 0))
        page_count = 1
        detected_tax_id = None
        detected_doc_date = None
        metrics = res.metrics
    else:
        keywords = [kw for kw in (rule.required_keywords_csv or "").split("|") if kw]
        res_pdf = inspect_pdf_bytes(
            raw,
            min_pages=rule.min_pages,
            max_pages=rule.max_pages,
            min_sharpness_score=float(rule.min_sharpness_score),
            must_match_target_tax_id=rule.must_match_target_tax_id,
            target_tax_id=request.target_tax_id,
            required_keywords=keywords,
            max_age_days=rule.max_age_days,
            allow_scanned_assisted_review=rule.allow_scanned_pdf_assisted_review,
        )
        if not res_pdf.passed:
            raise RuntimeError(f"Sample PDF válido falhou na validação: {source_path.name} -> {res_pdf.rejection_code}")
        ext = ".pdf"
        mime_type = "application/pdf"
        sharpness = int(round(res_pdf.sharpness_score)) if res_pdf.sharpness_score is not None else None
        brightness = int(round(res_pdf.brightness_score)) if res_pdf.brightness_score is not None else None
        page_count = res_pdf.page_count or 1
        detected_tax_id = res_pdf.detected_tax_id
        detected_doc_date = res_pdf.detected_doc_date
        metrics = res_pdf.metrics

    canonical = f"{rule.sort_order:02d}_{rule.code}_{request.target_tax_id}{ext}"
    req_dir = storage_dir / f"tenant_{request.tenant_id}" / request.protocol_code
    req_dir.mkdir(parents=True, exist_ok=True)
    dest_path = req_dir / canonical
    dest_path.write_bytes(raw)

    item = session.exec(
        select(SubmittedItem).where(
            SubmittedItem.request_id == request.id,
            SubmittedItem.rule_id == rule.id,
        )
    ).first()
    if item is None:
        item = SubmittedItem(request_id=request.id or 0, rule_id=rule.id or 0)

    item.status = "VALIDATED"
    item.original_filename = source_path.name
    item.canonical_filename = canonical
    item.stored_path = str(dest_path)
    item.mime_type = mime_type
    item.size_bytes = len(raw)
    item.file_sha256 = sha256
    item.sharpness_score = sharpness
    item.brightness_score = brightness
    item.page_count = page_count
    item.detected_tax_id = detected_tax_id
    item.detected_doc_date = detected_doc_date
    item.validated_at = validated_at
    item.purged_at = None
    session.add(item)

    session.add(
        ValidationAttemptLog(
            request_id=request.id or 0,
            rule_id=rule.id or 0,
            attempted_filename=source_path.name,
            passed=True,
            rejection_code="OK",
            rejection_reason_ptbr="Documento homologado pelo motor determinístico.",
            measured_metrics_json=json.dumps(metrics),
            attempted_at=validated_at,
        )
    )
    return item


def _ensure_tenant(
    session: Session,
    *,
    slug: str,
    name: str,
    cnpj: str,
    lgpd_retention_days: int = 30,
    lgpd_auto_purge: bool = True,
) -> Tenant:
    existing = session.exec(select(Tenant).where(Tenant.slug == slug)).first()
    if existing:
        return existing
    tenant = Tenant(
        slug=slug,
        name=name,
        cnpj=cnpj,
        lgpd_retention_days=lgpd_retention_days,
        lgpd_auto_purge=lgpd_auto_purge,
        plan_price_cents=get_settings().PLAN_PRICE_CENTS,
    )
    session.add(tenant)
    session.commit()
    session.refresh(tenant)
    return tenant


def _ensure_analyst_user(
    session: Session,
    *,
    tenant_id: int,
    email: str,
    full_name: str,
    password: str,
    role: str = "ADMIN",
) -> AnalystUser:
    existing = session.exec(select(AnalystUser).where(AnalystUser.email == email)).first()
    if existing:
        return existing
    user = AnalystUser(
        tenant_id=tenant_id,
        email=email,
        full_name=full_name,
        password_hash=hash_password(password),
        role=role,
        is_active=True,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def _create_template_with_rules(
    session: Session,
    *,
    tenant_id: int,
    slug: str,
    name: str,
    sector: str,
    description: str,
    rules_data: list[dict[str, Any]],
) -> tuple[PlaybookTemplate, list[RequirementRule]]:
    existing = session.exec(
        select(PlaybookTemplate).where(
            PlaybookTemplate.tenant_id == tenant_id,
            PlaybookTemplate.slug == slug,
        )
    ).first()
    if existing:
        existing_rules = list(
            session.exec(
                select(RequirementRule)
                .where(RequirementRule.template_id == existing.id)
                .order_by(RequirementRule.sort_order)
            ).all()
        )
        return existing, existing_rules

    template = PlaybookTemplate(
        tenant_id=tenant_id,
        slug=slug,
        name=name,
        sector=sector,
        description=description,
        is_active=True,
    )
    session.add(template)
    session.commit()
    session.refresh(template)

    created_rules: list[RequirementRule] = []
    for data in rules_data:
        rule = RequirementRule(template_id=template.id or 0, **data)
        session.add(rule)
        created_rules.append(rule)
    session.commit()
    for rule in created_rules:
        session.refresh(rule)
    return template, created_rules


def run_startup_lgpd_sweep(session: Session) -> None:
    """Executa expurgo automático para todos os tenants com lgpd_auto_purge=True."""
    tenants = list(session.exec(select(Tenant).where(Tenant.lgpd_auto_purge.is_(True))).all())
    for tenant in tenants:
        if tenant.id is not None:
            run_lgpd_purge(session, tenant.id, trigger_mode="AUTO_POLICY")


def run_seed(
    session: Session,
    *,
    storage_dir: Path | None = None,
    sample_dir: Path | None = None,
    force: bool = False,
) -> dict[str, Any]:
    """Popula sample_docs/, 2 Tenants isolados, Templates B2B e solicitações de demonstração."""
    samples = ensure_sample_docs(sample_dir)
    resolved_storage = storage_dir or get_settings().STORAGE_DIR
    resolved_storage.mkdir(parents=True, exist_ok=True)

    existing_tenants = session.exec(select(Tenant)).all()
    if existing_tenants and not force:
        run_startup_lgpd_sweep(session)
        existing_templates = session.exec(select(PlaybookTemplate)).all()
        existing_requests = session.exec(select(CollectionRequest)).all()
        return {
            "seeded": False,
            "reason": "database_already_populated",
            "tenants_count": len(existing_tenants),
            "templates_count": len(existing_templates),
            "requests_count": len(existing_requests),
            "sample_files": sorted(samples.keys()),
        }

    # Tenant 1: Exata Contabilidade & Onboarding Ltda
    default_retention = get_settings().DEFAULT_LGPD_RETENTION_DAYS
    tenant1 = _ensure_tenant(
        session,
        slug="exata-contabil",
        name="Exata Contabilidade & Onboarding Ltda",
        cnpj=DEMO_COMPANY_CNPJ,
        lgpd_retention_days=default_retention,
        lgpd_auto_purge=True,
    )
    _ensure_analyst_user(
        session,
        tenant_id=tenant1.id or 1,
        email="demo@doccerto.com.br",
        full_name="Ana Paula Ribeiro",
        password="demo123",
        role="ADMIN",
    )

    # Tenant 2: Horizonte Gestão Imobiliária Ltda (para provar isolamento multi-tenant)
    tenant2 = _ensure_tenant(
        session,
        slug="horizonte-imoveis",
        name="Horizonte Gestão Imobiliária Ltda",
        cnpj=TENANT2_CNPJ,
        lgpd_retention_days=default_retention,
        lgpd_auto_purge=True,
    )
    _ensure_analyst_user(
        session,
        tenant_id=tenant2.id or 2,
        email="admin@horizonte.com.br",
        full_name="Carlos Eduardo Moraes",
        password="demo123",
        role="ADMIN",
    )

    t1, t1_rules = _create_template_with_rules(
        session,
        tenant_id=tenant1.id or 1,
        slug="locacao-imobiliaria-express",
        name="Locação Imobiliária Express",
        sector="IMOBILIARIO",
        description="Checklist padrão para análise de inquilino PF com checagem óptica de CNH/RG, endereço recente e CND.",
        rules_data=[
            {
                "code": "DOC_IDENTIDADE",
                "title": "Documento de Identidade com Foto (RG ou CNH)",
                "instructions": "Envie uma foto nítida, bem iluminada e sem reflexo de flash sobre o plástico.",
                "sort_order": 1,
                "allowed_formats": "IMAGE_ONLY",
                "min_pages": 1,
                "max_pages": 2,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": False,
                "required_keywords_csv": None,
                "max_age_days": None,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "COMP_ENDERECO",
                "title": "Comprovante de Residência Recente (até 90 dias)",
                "instructions": "PDF aberto (sem senha) de conta de energia, água ou internet no CPF do titular.",
                "sort_order": 2,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 5,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "ENERGIA|AGUA|INTERNET|CONTA|FATURA|VENCIMENTO|RESIDENCIA",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "CND_FEDERAL",
                "title": "Certidão Negativa de Débitos Federais (RFB)",
                "instructions": "PDF oficial da Certidão Negativa contendo o CPF do locatário e emissão recente.",
                "sort_order": 3,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 4,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "CERTIDAO|NEGATIVA|DEBITOS|REGULARIDADE",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
        ],
    )

    t2, t2_rules = _create_template_with_rules(
        session,
        tenant_id=tenant1.id or 1,
        slug="admissao-clt-zero-papel",
        name="Admissão CLT Zero-Papel",
        sector="RH_ADMISSAO",
        description="Coleta guiada de documentos admissionais para Departamento Pessoal sem retrabalho no WhatsApp.",
        rules_data=[
            {
                "code": "DOC_IDENTIDADE",
                "title": "RG ou CNH Aberta (Foto Nítida)",
                "instructions": "Apoie o documento sobre uma mesa iluminada e garanta foco total nos números.",
                "sort_order": 1,
                "allowed_formats": "IMAGE_ONLY",
                "min_pages": 1,
                "max_pages": 2,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": False,
                "required_keywords_csv": None,
                "max_age_days": None,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "COMP_RESIDENCIA",
                "title": "Comprovante de Endereço Atualizado (90 dias)",
                "instructions": "Envie a fatura digital original em PDF sem senha e emitida nos últimos 90 dias.",
                "sort_order": 2,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 5,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "ENERGIA|AGUA|INTERNET|CONTA|FATURA|RESIDENCIA",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "CERTIDAO_REGULARIDADE_CPF",
                "title": "Certidão de Regularidade Cadastral CPF",
                "instructions": "PDF emitido no portal oficial com o CPF correto do candidato.",
                "sort_order": 3,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 4,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "CERTIDAO|NEGATIVA|REGULARIDADE|CPF",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
        ],
    )

    t3, t3_rules = _create_template_with_rules(
        session,
        tenant_id=tenant1.id or 1,
        slug="abertura-simples-nacional",
        name="Abertura de Empresa Simples Nacional",
        sector="CONTABIL",
        description="Onboarding societário e fiscal para escritórios de contabilidade com conferência de CNPJ e CND.",
        rules_data=[
            {
                "code": "DOC_SOCIO_IDENTIDADE",
                "title": "Documento Oficial com Foto do Sócio Administrador",
                "instructions": "Foto nítida de CNH ou CIN/RG em local bem iluminado.",
                "sort_order": 1,
                "allowed_formats": "IMAGE_ONLY",
                "min_pages": 1,
                "max_pages": 2,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": False,
                "required_keywords_csv": None,
                "max_age_days": None,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "COMP_ENDERECO_FISCAL",
                "title": "Comprovante de Endereço Comercial / IPTU",
                "instructions": "Conta de consumo ou capa do IPTU em PDF aberto com até 90 dias.",
                "sort_order": 2,
                "allowed_formats": "PDF_OR_IMAGE",
                "min_pages": 1,
                "max_pages": 6,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": False,
                "required_keywords_csv": "ENERGIA|AGUA|INTERNET|CONTA|FATURA|ENDERECO|IPTU",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "CND_CONJUNTA_RFB",
                "title": "Certidão Negativa Conjunta RFB / PGFN",
                "instructions": "PDF válido contendo o CNPJ da empresa e emissão dentro dos últimos 90 dias.",
                "sort_order": 3,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 5,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "CERTIDAO|NEGATIVA|TRIBUTOS|REGULARIDADE",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
        ],
    )

    # Template isolado do Tenant 2
    t_tenant2, t_tenant2_rules = _create_template_with_rules(
        session,
        tenant_id=tenant2.id or 2,
        slug="locacao-residencial-horizonte",
        name="Locação Residencial Horizonte",
        sector="IMOBILIARIO",
        description="Playbook exclusivo da Horizonte Gestão Imobiliária para contratos de locação.",
        rules_data=[
            {
                "code": "DOC_IDENTIDADE",
                "title": "CNH ou RG do Locatário",
                "instructions": "Foto nítida sem reflexos.",
                "sort_order": 1,
                "allowed_formats": "IMAGE_ONLY",
                "min_pages": 1,
                "max_pages": 2,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": False,
                "required_keywords_csv": None,
                "max_age_days": None,
                "allow_scanned_pdf_assisted_review": True,
            },
            {
                "code": "COMP_ENDERECO",
                "title": "Comprovante de Endereço Atualizado",
                "instructions": "PDF aberto de conta de consumo recente (até 90 dias).",
                "sort_order": 2,
                "allowed_formats": "PDF_ONLY",
                "min_pages": 1,
                "max_pages": 5,
                "min_sharpness_score": 85,
                "must_match_target_tax_id": True,
                "required_keywords_csv": "ENERGIA|AGUA|INTERNET|CONTA|FATURA",
                "max_age_days": 90,
                "allow_scanned_pdf_assisted_review": True,
            },
        ],
    )

    existing_requests = session.exec(select(CollectionRequest)).all()
    if existing_requests:
        run_startup_lgpd_sweep(session)
        return {
            "seeded": True,
            "tenants_count": 2,
            "templates_count": 4,
            "requests_count": len(existing_requests),
            "sample_files": sorted(samples.keys()),
        }

    now = utcnow()

    # Solicitação 1 (Tenant 1): READY_FOR_REVIEW (100% completa com 4 bloqueios evitados)
    req1_created = now - datetime.timedelta(hours=5)
    req1_completed = now - datetime.timedelta(minutes=25)
    req1 = CollectionRequest(
        tenant_id=tenant1.id or 1,
        protocol_code="COL-2026-0001",
        public_token="11111111-1111-4111-8111-111111111101",
        template_id=t1.id or 1,
        client_name="Mariana Costa Albuquerque",
        client_email_or_phone="mariana.albuquerque@exemplo.com.br | (11) 99812-4410",
        target_tax_id=DEMO_CLIENT_CPF,
        status="READY_FOR_REVIEW",
        blocked_attempts_count=4,
        created_at=req1_created,
        completed_at=req1_completed,
        expires_at=req1_completed + datetime.timedelta(days=tenant1.lgpd_retention_days),
    )
    session.add(req1)
    session.commit()
    session.refresh(req1)

    for rule in t1_rules:
        session.add(SubmittedItem(request_id=req1.id or 0, rule_id=rule.id or 0, status="MISSING"))
    session.commit()

    req1_blocks = [
        (
            t1_rules[0].id or 0,
            "foto_cnh_tremida.jpg",
            "IMAGE_BLURRY",
            "Foto sem foco suficiente (nitidez 14.2 abaixo do mínimo 85) — apoie o documento sobre uma mesa iluminada e tente novamente.",
            {"sharpness_score": 14.2, "min_sharpness_score": 85.0, "brightness_score": 182.4},
            now - datetime.timedelta(hours=4, minutes=40),
        ),
        (
            t1_rules[0].id or 0,
            "rg_sala_escura.jpg",
            "IMAGE_TOO_DARK",
            "Imagem muito escura (luminosidade 16/255, mínimo 45) — acenda a luz do ambiente e fotografe o documento sem sombras.",
            {"brightness_score": 16.4, "sharpness_score": 11.8},
            now - datetime.timedelta(hours=4, minutes=30),
        ),
        (
            t1_rules[1].id or 0,
            "fatura_banco_fechada.pdf",
            "PDF_PASSWORD_PROTECTED",
            "Este PDF exige senha para abrir — exporte a versão aberta ou desbloqueada antes de enviar.",
            {"is_encrypted": True},
            now - datetime.timedelta(hours=2, minutes=15),
        ),
        (
            t1_rules[1].id or 0,
            "conta_luz_2023.pdf",
            "DOCUMENT_EXPIRED",
            "Documento vencido ou antigo (data mais recente detectada: 25/03/2023; máximo aceito: 90 dias).",
            {"newest_date": "2023-03-25", "max_age_days": 90},
            now - datetime.timedelta(hours=1, minutes=50),
        ),
    ]
    for rule_id, fname, code, reason, metrics, ts in req1_blocks:
        session.add(
            ValidationAttemptLog(
                request_id=req1.id or 0,
                rule_id=rule_id,
                attempted_filename=fname,
                passed=False,
                rejection_code=code,
                rejection_reason_ptbr=reason,
                measured_metrics_json=json.dumps(metrics),
                attempted_at=ts,
            )
        )

    _store_validated_sample(
        session=session,
        storage_dir=resolved_storage,
        request=req1,
        rule=t1_rules[0],
        source_path=samples["rg_nitido_valido.jpg"],
        validated_at=now - datetime.timedelta(hours=4, minutes=20),
    )
    _store_validated_sample(
        session=session,
        storage_dir=resolved_storage,
        request=req1,
        rule=t1_rules[1],
        source_path=samples["comprovante_residencia_valido.pdf"],
        validated_at=now - datetime.timedelta(hours=1, minutes=40),
    )
    _store_validated_sample(
        session=session,
        storage_dir=resolved_storage,
        request=req1,
        rule=t1_rules[2],
        source_path=samples["certidao_negativa_valida.pdf"],
        validated_at=now - datetime.timedelta(minutes=25),
    )

    # Solicitação 2 (Tenant 1): PENDING_CLIENT (1 de 3 itens validado, número WhatsApp pronto)
    req2_created = now - datetime.timedelta(hours=3)
    req2 = CollectionRequest(
        tenant_id=tenant1.id or 1,
        protocol_code="COL-2026-0002",
        public_token="22222222-2222-4222-8222-222222222202",
        template_id=t2.id or 2,
        client_name="Rafael Mendes Ferreira",
        client_email_or_phone="(11) 98765-4321",
        target_tax_id=DEMO_CLIENT_CPF,
        status="PENDING_CLIENT",
        blocked_attempts_count=3,
        created_at=req2_created,
        completed_at=None,
        expires_at=req2_created + datetime.timedelta(days=tenant1.lgpd_retention_days),
    )
    session.add(req2)
    session.commit()
    session.refresh(req2)

    for rule in t2_rules:
        session.add(SubmittedItem(request_id=req2.id or 0, rule_id=rule.id or 0, status="MISSING"))
    session.commit()

    _store_validated_sample(
        session=session,
        storage_dir=resolved_storage,
        request=req2,
        rule=t2_rules[0],
        source_path=samples["rg_nitido_valido.jpg"],
        validated_at=now - datetime.timedelta(hours=2, minutes=10),
    )

    req2_blocks = [
        (
            t2_rules[0].id or 0,
            "cnh_desfocada_whatsapp.jpg",
            "IMAGE_BLURRY",
            "Foto sem foco suficiente (nitidez 11.4 abaixo do mínimo 85) — apoie o documento sobre uma mesa iluminada e tente novamente.",
            {"sharpness_score": 11.4, "min_sharpness_score": 85.0},
            now - datetime.timedelta(hours=2, minutes=30),
        ),
        (
            t2_rules[1].id or 0,
            "fatura_com_senha.pdf",
            "PDF_PASSWORD_PROTECTED",
            "Este PDF exige senha para abrir — exporte a versão aberta ou desbloqueada antes de enviar.",
            {"is_encrypted": True},
            now - datetime.timedelta(hours=1, minutes=5),
        ),
        (
            t2_rules[2].id or 0,
            "certidao_esposa.pdf",
            "TAX_ID_MISMATCH",
            "Documento pertence a outro titular (111.444.777-35). Envie o documento emitido para 529.982.247-25.",
            {"detected_tax_ids": ["11144477735"]},
            now - datetime.timedelta(minutes=40),
        ),
    ]
    for rule_id, fname, code, reason, metrics, ts in req2_blocks:
        session.add(
            ValidationAttemptLog(
                request_id=req2.id or 0,
                rule_id=rule_id,
                attempted_filename=fname,
                passed=False,
                rejection_code=code,
                rejection_reason_ptbr=reason,
                measured_metrics_json=json.dumps(metrics),
                attempted_at=ts,
            )
        )

    # Solicitação 3 (Tenant 1): PENDING_CLIENT (CNPJ PJ com 0 de 3 itens)
    req3_created = now - datetime.timedelta(hours=1)
    req3 = CollectionRequest(
        tenant_id=tenant1.id or 1,
        protocol_code="COL-2026-0003",
        public_token="33333333-3333-4333-8333-333333333303",
        template_id=t3.id or 3,
        client_name="TechNova Consultoria e Sistemas Ltda",
        client_email_or_phone="fiscal@technova.com.br",
        target_tax_id=DEMO_COMPANY_CNPJ,
        status="PENDING_CLIENT",
        blocked_attempts_count=2,
        created_at=req3_created,
        completed_at=None,
        expires_at=req3_created + datetime.timedelta(days=tenant1.lgpd_retention_days),
    )
    session.add(req3)
    session.commit()
    session.refresh(req3)

    for rule in t3_rules:
        session.add(SubmittedItem(request_id=req3.id or 0, rule_id=rule.id or 0, status="MISSING"))

    req3_blocks = [
        (
            t3_rules[0].id or 0,
            "foto_socio_escura.jpg",
            "IMAGE_TOO_DARK",
            "Imagem muito escura (luminosidade 17/255, mínimo 45) — acenda a luz do ambiente e fotografe o documento sem sombras.",
            {"brightness_score": 17.1},
            now - datetime.timedelta(minutes=35),
        ),
        (
            t3_rules[1].id or 0,
            "conta_energia_2023.pdf",
            "DOCUMENT_EXPIRED",
            "Documento vencido ou antigo (data mais recente detectada: 25/03/2023; máximo aceito: 90 dias).",
            {"newest_date": "2023-03-25", "max_age_days": 90},
            now - datetime.timedelta(minutes=20),
        ),
    ]
    for rule_id, fname, code, reason, metrics, ts in req3_blocks:
        session.add(
            ValidationAttemptLog(
                request_id=req3.id or 0,
                rule_id=rule_id,
                attempted_filename=fname,
                passed=False,
                rejection_code=code,
                rejection_reason_ptbr=reason,
                measured_metrics_json=json.dumps(metrics),
                attempted_at=ts,
            )
        )

    # Solicitação isolada do Tenant 2 (mesmo protocol_code COL-2026-0001 permitido por UniqueConstraint por tenant!)
    req_t2_created = now - datetime.timedelta(hours=2)
    req_t2 = CollectionRequest(
        tenant_id=tenant2.id or 2,
        protocol_code="COL-2026-0001",
        public_token="44444444-4444-4444-8444-444444444404",
        template_id=t_tenant2.id or 4,
        client_name="Lucas Andrade Horizonte",
        client_email_or_phone="(21) 99234-5678",
        target_tax_id=OTHER_VALID_CPF,
        status="PENDING_CLIENT",
        blocked_attempts_count=0,
        created_at=req_t2_created,
        completed_at=None,
        expires_at=req_t2_created + datetime.timedelta(days=tenant2.lgpd_retention_days),
    )
    session.add(req_t2)
    session.commit()
    session.refresh(req_t2)

    for rule in t_tenant2_rules:
        session.add(SubmittedItem(request_id=req_t2.id or 0, rule_id=rule.id or 0, status="MISSING"))

    session.commit()
    run_startup_lgpd_sweep(session)

    return {
        "seeded": True,
        "tenants_count": 2,
        "templates_count": 4,
        "requests_count": 4,
        "sample_files": sorted(samples.keys()),
    }
