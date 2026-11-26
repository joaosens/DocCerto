"""Configurações da aplicação DocCerto via Pydantic Settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
REPO_ROOT = BACKEND_DIR.parent
LOCAL_HOSTS = {"localhost", "127.0.0.1", ""}


def _extract_host(domain_or_url: str) -> str:
    raw = (domain_or_url or "").strip().lower()
    if "://" in raw:
        raw = raw.split("://", 1)[1]
    raw = raw.split("/", 1)[0]
    return raw.split(":", 1)[0]


def _build_origin_url(domain_or_url: str, default_host: str, env: str = "production") -> str:
    raw = (domain_or_url or "").strip().rstrip("/")
    if not raw:
        raw = default_host
    lower = raw.lower()
    if lower.startswith("http://") or lower.startswith("https://"):
        return raw
    host = _extract_host(raw)
    scheme = "http" if (env.strip().lower() == "development" or host in LOCAL_HOSTS) else "https"
    return f"{scheme}://{raw}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    APP_NAME: str = "DocCerto API"

    # Tipo de Execução
    ENV: str = "production"
    DEBUG: bool = False

    # Domínios Públicos
    APP_DOMAIN: str = "localhost:3000"
    API_DOMAIN: str = "localhost:8000"
    ACME_EMAIL: str = "contato@senslabs.com.br"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Banco de Dados (PostgreSQL em produção / SQLite fallback offline)
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = ""
    POSTGRES_DB: str = "doccerto"
    DATABASE_URL: str = "sqlite:///./doccerto.db"

    # Segurança & Autenticação
    SECRET_KEY: str = "doccerto-dev-secret-key-change-in-production"
    JWT_SECRET: str = "night-shift-deterministic-jwt-secret-2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Payments (Mercado Pago — opcional até o projeto habilitar cobrança)
    PLAN_PRICE_CENTS: int = Field(
        default=9700,
        validation_alias=AliasChoices("PLAN_PRICE_CENTS", "PRO_PLAN_PRICE_CENTS"),
    )
    MERCADOPAGO_ACCESS_TOKEN: str | None = None
    MERCADOPAGO_PUBLIC_KEY: str | None = None
    MERCADOPAGO_WEBHOOK_SECRET: str | None = None

    # E-mails automáticos transacionais (Brevo SMTP — opcional até habilitar notificações)
    SMTP_HOST: str = "smtp-relay.brevo.com"
    SMTP_PORT: int = 587
    SMTP_TLS: bool = True
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    EMAIL_FROM_NAME: str = "Sens Labs"
    EMAIL_FROM: str = "contato@senslabs.com.br"

    # Regras de Negócio, Storage & Limites (DocCerto)
    STORAGE_DIR: Path = BACKEND_DIR / "storage" / "requests"
    SAMPLE_DOCS_DIR: Path = REPO_ROOT / "sample_docs"
    MAX_UPLOAD_MB: int = 15
    SAVED_MINUTES_PER_BLOCKED_ATTEMPT: int = 8
    DEFAULT_LGPD_RETENTION_DAYS: int = 30
    LGPD_EXPIRING_SOON_DAYS: int = 7
    IMAGE_MIN_SHORT_SIDE_PX: int = 600
    IMAGE_MIN_LONG_SIDE_PX: int = 800
    IMAGE_ANALYSIS_MAX_SIDE_PX: int = 1000
    IMAGE_MIN_BRIGHTNESS: float = 45.0
    IMAGE_MAX_BRIGHTNESS: float = 242.0
    DEFAULT_MIN_SHARPNESS_SCORE: float = 85.0
    PDF_FUTURE_DUE_DATE_TOLERANCE_DAYS: int = 35
    PBKDF2_ITERATIONS: int = 120_000
    SEED_ON_STARTUP: bool = True

    @model_validator(mode="after")
    def _validate_pricing(self) -> "Settings":
        if self.PLAN_PRICE_CENTS <= 0:
            raise ValueError("PLAN_PRICE_CENTS deve ser maior que zero.")
        return self

    @property
    def frontend_url(self) -> str:
        return _build_origin_url(self.APP_DOMAIN, "localhost:3000", self.ENV)

    @property
    def backend_url(self) -> str:
        return _build_origin_url(self.API_DOMAIN, "localhost:8000", self.ENV)

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [item.strip().rstrip("/") for item in self.CORS_ORIGINS.split(",") if item.strip()]
        frontend = self.frontend_url.strip().rstrip("/")
        if frontend and frontend not in origins:
            origins.append(frontend)
        return origins

    @property
    def cors_origin_list(self) -> list[str]:
        return self.cors_origins_list

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024

    @property
    def jwt_secret_key(self) -> str:
        return self.JWT_SECRET

    @property
    def jwt_expire_minutes(self) -> int:
        return self.ACCESS_TOKEN_EXPIRE_MINUTES

    @property
    def is_production(self) -> bool:
        db_lower = self.DATABASE_URL.strip().lower()
        if db_lower.startswith(("postgres://", "postgresql://", "postgresql+")):
            return True
        if self.ENV.strip().lower() == "production" and _extract_host(self.APP_DOMAIN) not in LOCAL_HOSTS:
            return True
        return False


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    return settings
