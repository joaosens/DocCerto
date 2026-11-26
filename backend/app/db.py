"""Engine SQLModel, inicialização/migração limpa de tabelas e sessão por requisição."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

from app.config import get_settings


def build_engine(database_url: str | None = None) -> Engine:
    url = (database_url or get_settings().DATABASE_URL).strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    is_sqlite = url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    if is_sqlite:
        return create_engine(url, echo=False, connect_args=connect_args)
    return create_engine(url, echo=False, connect_args=connect_args, pool_pre_ping=True)


engine = build_engine()


def _is_legacy_schema(eng: Engine) -> bool:
    inspector = inspect(eng)
    tables = set(inspector.get_table_names())
    if not tables:
        return False

    required_tables = {
        "tenants",
        "analyst_users",
        "playbook_templates",
        "requirement_rules",
        "collection_requests",
        "submitted_items",
        "validation_attempt_logs",
        "lgpd_purge_logs",
    }
    if "playbook_templates" in tables and not required_tables.issubset(tables):
        return True

    if "playbook_templates" in tables:
        tpl_cols = {col["name"] for col in inspector.get_columns("playbook_templates")}
        if "tenant_id" not in tpl_cols:
            return True

    if "requirement_rules" in tables:
        rule_cols = {col["name"] for col in inspector.get_columns("requirement_rules")}
        if "allow_scanned_pdf_assisted_review" not in rule_cols:
            return True

    if "collection_requests" in tables:
        req_cols = {col["name"] for col in inspector.get_columns("collection_requests")}
        if not {"tenant_id", "expires_at", "files_purged_at"}.issubset(req_cols):
            return True

    if "submitted_items" in tables:
        item_cols = {col["name"] for col in inspector.get_columns("submitted_items")}
        if not {"purged_at", "review_notes"}.issubset(item_cols):
            return True

    return False


def _ensure_tenant_billing_columns(eng: Engine) -> None:
    """Adiciona colunas de assinatura/checkout em bancos SQLite/PostgreSQL já existentes."""
    inspector = inspect(eng)
    if "tenants" not in set(inspector.get_table_names()):
        return
    existing_cols = {col["name"] for col in inspector.get_columns("tenants")}
    additions: list[tuple[str, str]] = [
        ("plan_status", "VARCHAR(32) NOT NULL DEFAULT 'TRIAL'"),
        ("plan_price_cents", "INTEGER NOT NULL DEFAULT 9700"),
        ("payment_provider", "VARCHAR(32)"),
        ("external_charge_id", "VARCHAR(96)"),
        ("pix_copy_paste", "VARCHAR(512)"),
        ("pix_qr_base64", "TEXT"),
        ("unlocked_at", "TIMESTAMP"),
    ]
    missing = [(col, ddl) for col, ddl in additions if col not in existing_cols]
    if not missing:
        return
    with eng.begin() as conn:
        for col, ddl in missing:
            conn.execute(text(f"ALTER TABLE tenants ADD COLUMN {col} {ddl}"))


def init_db(target_engine: Engine | None = None) -> None:
    """Garante criação de todas as tabelas SQLModel (recria schema legado v0.1 se detectado)."""
    import app.models.entities  # noqa: F401

    eng = target_engine or engine
    if _is_legacy_schema(eng):
        inspector = inspect(eng)
        existing = set(inspector.get_table_names())
        with eng.begin() as conn:
            if eng.dialect.name == "sqlite":
                conn.execute(text("PRAGMA foreign_keys = OFF"))
            for table_name in (
                "lgpd_purge_logs",
                "validation_attempt_logs",
                "submitted_items",
                "collection_requests",
                "requirement_rules",
                "playbook_templates",
                "analyst_users",
                "tenants",
            ):
                if table_name in existing:
                    conn.execute(text(f"DROP TABLE IF EXISTS {table_name}"))
            if eng.dialect.name == "sqlite":
                conn.execute(text("PRAGMA foreign_keys = ON"))

    SQLModel.metadata.create_all(eng)
    _ensure_tenant_billing_columns(eng)


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
