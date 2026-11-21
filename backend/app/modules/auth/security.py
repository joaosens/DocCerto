"""Autenticação e autorização determinística via stdlib puro (PBKDF2-SHA256 e JWT HS256 RFC 7519)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from fastapi import Depends, Header, HTTPException, Query, status
from sqlmodel import Session

from app.config import get_settings
from app.db import get_session
from app.models.entities import AnalystUser

PBKDF2_ITERATIONS = 120_000


class TokenError(ValueError):
    """Erro ao validar ou decodificar token JWT."""


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode((encoded + padding).encode("ascii"))


def hash_password(password: str, *, salt: str | None = None) -> str:
    """Gera hash PBKDF2-HMAC-SHA256 salgado sem dependências externas."""
    iterations = get_settings().PBKDF2_ITERATIONS
    chosen_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        chosen_salt.encode("utf-8"),
        iterations,
    )
    return f"pbkdf2_sha256${iterations}${chosen_salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verifica senha contra hash PBKDF2 em tempo constante."""
    try:
        scheme, iter_str, salt, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        candidate = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        ).hex()
        return hmac.compare_digest(candidate, expected_hex)
    except Exception:
        return False


def create_access_token(
    payload: dict[str, Any],
    *,
    secret_key: str | None = None,
    expires_minutes: int | None = None,
) -> str:
    """Assina JWT HS256 conforme RFC 7519 usando apenas stdlib."""
    settings = get_settings()
    algorithm = settings.JWT_ALGORITHM.strip().upper()
    if algorithm != "HS256":
        raise TokenError(f"Algoritmo JWT não suportado: {algorithm}")
    secret = (secret_key or settings.JWT_SECRET).encode("utf-8")
    ttl_minutes = expires_minutes if expires_minutes is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES

    now = int(time.time())
    header = {"alg": algorithm, "typ": "JWT"}
    claims: dict[str, Any] = {
        **payload,
        "iat": now,
        "exp": now + max(1, int(ttl_minutes)) * 60,
    }

    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(claims, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(secret, signing_input, hashlib.sha256).digest()
    signature_b64 = _b64url_encode(signature)
    return f"{header_b64}.{payload_b64}.{signature_b64}"


def decode_access_token(
    token: str,
    *,
    secret_key: str | None = None,
) -> dict[str, Any]:
    """Valida assinatura HS256 e expiração do JWT."""
    settings = get_settings()
    expected_alg = settings.JWT_ALGORITHM.strip().upper()
    if expected_alg != "HS256":
        raise TokenError(f"Algoritmo JWT não suportado: {expected_alg}")
    secret = (secret_key or settings.JWT_SECRET).encode("utf-8")

    parts = (token or "").strip().split(".")
    if len(parts) != 3:
        raise TokenError("Formato de token JWT inválido.")

    header_b64, payload_b64, signature_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(secret, signing_input, hashlib.sha256).digest()

    try:
        provided_sig = _b64url_decode(signature_b64)
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        claims = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise TokenError("Token JWT malformado.") from exc

    if not isinstance(header, dict) or header.get("alg") != expected_alg:
        raise TokenError("Algoritmo JWT não suportado.")

    if not hmac.compare_digest(provided_sig, expected_sig):
        raise TokenError("Assinatura JWT inválida.")

    if not isinstance(claims, dict):
        raise TokenError("Payload JWT inválido.")

    exp = claims.get("exp")
    if exp is None or int(time.time()) >= int(exp):
        raise TokenError("Token JWT expirado.")

    return claims


def _extract_bearer_token(
    authorization: str | None,
    access_token: str | None,
    token: str | None,
) -> str | None:
    if authorization:
        parts = authorization.strip().split(None, 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    if access_token and access_token.strip():
        return access_token.strip()
    if token and token.strip():
        return token.strip()
    return None


def get_current_analyst(
    authorization: str | None = Header(default=None, alias="Authorization"),
    access_token: str | None = Query(default=None, alias="access_token"),
    token: str | None = Query(default=None, alias="token"),
    session: Session = Depends(get_session),
) -> AnalystUser:
    """Dependência FastAPI que exige JWT válido via Header Bearer ou query param."""
    raw_token = _extract_bearer_token(authorization, access_token, token)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação obrigatória para acessar o painel do escritório.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        claims = decode_access_token(raw_token)
        user_id = int(claims.get("sub"))
        token_tenant_id = int(claims.get("tenant_id"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de acesso inválido ou expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    analyst = session.get(AnalystUser, user_id)
    if analyst is None or not analyst.is_active or analyst.tenant_id != token_tenant_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sessão de analista inválida ou desativada.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return analyst
