"""Rotas de autenticação JWT multi-tenant (/api/auth/*)."""

from __future__ import annotations

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import AnalystUser, Tenant
from app.modules.auth.security import (
    create_access_token,
    get_current_analyst,
    verify_password,
)
from app.schemas.api import (
    AnalystUserRead,
    AuthMeResponse,
    AuthTokenResponse,
    DemoLoginRequest,
    LoginRequest,
    TenantRead,
)

router = APIRouter(prefix="/api/auth", tags=["Auth"])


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
