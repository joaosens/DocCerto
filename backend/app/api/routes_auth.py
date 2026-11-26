"""Rotas de autenticação JWT multi-tenant (/api/auth/*)."""

from __future__ import annotations

import re
import secrets

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import AnalystUser, PlaybookTemplate, RequirementRule, Tenant
from app.modules.auth.security import (
    create_access_token,
    get_current_analyst,
    hash_password,
    verify_password,
)
from app.modules.pdf_inspector.br_validators import strip_accents_upper, validate_tax_id
from app.schemas.api import (
    AnalystUserRead,
    AuthMeResponse,
    AuthTokenResponse,
    DemoLoginRequest,
    LoginRequest,
    SignupRequest,
    TenantRead,
)

router = APIRouter(prefix="/api/auth", tags=["Auth"])


def _slugify_company(name: str) -> str:
    ascii_name = strip_accents_upper(name).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_name).strip("-")
    return (slug[:80] or "tenant").strip("-")


def _default_template_for_sector(sector: str) -> tuple[str, str, str]:
    catalog = {
        "RH_ADMISSAO": (
            "admissao-clt-zero-papel",
            "Admissão CLT Zero-Papel",
            "Coleta guiada para admissão de colaboradores com bloqueio automático de CNH/RG borrados e comprovantes vencidos.",
        ),
        "CONTABIL": (
            "abertura-alteracao-cnpj",
            "Onboarding Contábil & Societário",
            "Recebimento pré-validado de documentos dos sócios, comprovante de endereço e certidões fiscais.",
        ),
        "IMOBILIARIO": (
            "locacao-imobiliaria-express",
            "Locação Imobiliária Express",
            "Checklist determinístico de aprovação cadastral com conferência de CPF, nitidez de documento e recência de fatura.",
        ),
        "DESPACHANTE": (
            "regularizacao-documental-express",
            "Regularização Documental Express",
            "Fluxo guiado para CNH, comprovante de residência e certidões sem idas e vindas no WhatsApp.",
        ),
    }
    return catalog.get(sector, catalog["RH_ADMISSAO"])


def _to_user_read(user: AnalystUser) -> AnalystUserRead:
    return AnalystUserRead(
        id=user.id or 0,
        tenant_id=user.tenant_id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
    )


def _to_tenant_read(tenant: Tenant) -> TenantRead:
    return TenantRead(
        id=tenant.id or 0,
        slug=tenant.slug,
        name=tenant.name,
        cnpj=tenant.cnpj,
        lgpd_retention_days=tenant.lgpd_retention_days,
        lgpd_auto_purge=tenant.lgpd_auto_purge,
        plan_status=tenant.plan_status,
        plan_price_cents=get_settings().PLAN_PRICE_CENTS,
        is_unlocked=(tenant.plan_status == "ACTIVE_PRO"),
    )


def _issue_token_response(user: AnalystUser, tenant: Tenant) -> AuthTokenResponse:
    settings = get_settings()
    token = create_access_token(
        {
            "sub": str(user.id or 0),
            "tenant_id": user.tenant_id,
            "email": user.email,
            "role": user.role,
        }
    )
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_to_user_read(user),
        tenant=_to_tenant_read(tenant),
    )


@router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    session: Session = Depends(get_session),
) -> AuthTokenResponse:
    email_norm = payload.email.strip().lower()
    user = session.exec(select(AnalystUser).where(AnalystUser.email == email_norm)).first()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha inválidos.",
        )

    tenant = session.get(Tenant, user.tenant_id)
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Escritório (tenant) não encontrado para este usuário.",
        )

    return _issue_token_response(user, tenant)


@router.post("/signup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def signup(
    payload: SignupRequest,
    session: Session = Depends(get_session),
) -> AuthTokenResponse:
    valid_tax, tax_digits, tax_type = validate_tax_id(payload.cnpj)
    if not valid_tax or tax_type != "CNPJ":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="CNPJ inválido no dígito verificador Módulo-11. Informe um CNPJ corporativo válido com 14 dígitos.",
        )

    email_norm = payload.email.strip().lower()
    existing_user = session.exec(select(AnalystUser).where(AnalystUser.email == email_norm)).first()
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Já existe uma conta cadastrada com este e-mail corporativo.",
        )

    base_slug = _slugify_company(payload.company_name)
    slug = base_slug
    if session.exec(select(Tenant).where(Tenant.slug == slug)).first() is not None:
        slug = f"{base_slug}-{secrets.token_hex(3)}"

    tenant = Tenant(
        slug=slug,
        name=payload.company_name.strip(),
        cnpj=tax_digits,
        lgpd_retention_days=30,
        lgpd_auto_purge=True,
        plan_price_cents=get_settings().PLAN_PRICE_CENTS,
    )
    session.add(tenant)
    session.commit()
    session.refresh(tenant)

    user = AnalystUser(
        tenant_id=tenant.id or 0,
        email=email_norm,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="ADMIN",
        is_active=True,
    )
    session.add(user)

    tpl_slug, tpl_name, tpl_desc = _default_template_for_sector(payload.sector)
    template = PlaybookTemplate(
        tenant_id=tenant.id or 0,
        slug=tpl_slug,
        name=tpl_name,
        sector=payload.sector,
        description=tpl_desc,
        is_active=True,
    )
    session.add(template)
    session.commit()
    session.refresh(user)
    session.refresh(template)

    default_rules = [
        RequirementRule(
            template_id=template.id or 0,
            code="DOC_IDENTIDADE",
            title="CNH ou RG com Foto (Frente e Verso)",
            instructions="Envie uma foto nítida e bem iluminada da CNH aberta ou RG, sem reflexo no plástico.",
            sort_order=1,
            allowed_formats="IMAGE_ONLY",
            min_pages=1,
            max_pages=2,
            min_sharpness_score=85,
            must_match_target_tax_id=False,
            required_keywords_csv=None,
            max_age_days=None,
            allow_scanned_pdf_assisted_review=False,
        ),
        RequirementRule(
            template_id=template.id or 0,
            code="COMP_ENDERECO",
            title="Comprovante de Residência Atualizado",
            instructions="Envie o PDF digital da conta de luz, água ou internet emitida nos últimos 90 dias em nome do titular.",
            sort_order=2,
            allowed_formats="PDF_ONLY",
            min_pages=1,
            max_pages=5,
            min_sharpness_score=85,
            must_match_target_tax_id=True,
            required_keywords_csv="ENERGIA|AGUA|INTERNET|CONTA|FATURA|VENCIMENTO",
            max_age_days=90,
            allow_scanned_pdf_assisted_review=True,
        ),
        RequirementRule(
            template_id=template.id or 0,
            code="CND_FEDERAL",
            title="Certidão ou Comprovante Cadastral",
            instructions="Envie o PDF sem senha contendo o CPF/CNPJ do titular.",
            sort_order=3,
            allowed_formats="PDF_ONLY",
            min_pages=1,
            max_pages=10,
            min_sharpness_score=85,
            must_match_target_tax_id=True,
            required_keywords_csv="CERTIDAO|NEGATIVA|RECEITA|CADASTRAL|REGULARIDADE",
            max_age_days=180,
            allow_scanned_pdf_assisted_review=True,
        ),
    ]
    for rule in default_rules:
        session.add(rule)
    session.commit()

    return _issue_token_response(user, tenant)


@router.post("/demo-login", response_model=AuthTokenResponse)
def demo_login(
    payload: DemoLoginRequest | None = Body(default=None),
    session: Session = Depends(get_session),
) -> AuthTokenResponse:
    target_slug = (payload.tenant_slug if payload else "exata-contabil").strip() or "exata-contabil"
    tenant = session.exec(select(Tenant).where(Tenant.slug == target_slug)).first()
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tenant demo '{target_slug}' não encontrado.",
        )

    user = session.exec(
        select(AnalystUser)
        .where(
            AnalystUser.tenant_id == tenant.id,
            AnalystUser.is_active.is_(True),
        )
        .order_by(AnalystUser.id)
    ).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nenhum analista ativo encontrado para o tenant demo.",
        )

    return _issue_token_response(user, tenant)


@router.get("/me", response_model=AuthMeResponse)
def get_me(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> AuthMeResponse:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tenant não encontrado.",
        )
    return AuthMeResponse(
        user=_to_user_read(analyst),
        tenant=_to_tenant_read(tenant),
    )
