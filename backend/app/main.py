"""Entrypoint FastAPI do DocCerto com CORS, Seed multi-tenant e varredura LGPD no startup."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app import db as db_module
from app.api.routes_auth import router as auth_router
from app.api.routes_lgpd import router as lgpd_router
from app.api.routes_payments import router as payments_router
from app.api.routes_portal import router as portal_router
from app.api.routes_requests import router as requests_router
from app.api.routes_templates import router as templates_router
from app.config import LOCAL_HOSTS, _extract_host, get_settings
from app.db import get_session
from app.seed import run_seed, run_startup_lgpd_sweep

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    is_non_local = _extract_host(settings.APP_DOMAIN) not in LOCAL_HOSTS
    if settings.ENV.strip().lower() == "production" and is_non_local:
        if settings.DEBUG:
            logger.warning("DEBUG=true detectado em produção; defina DEBUG=false em .env.prod.")
        if settings.JWT_SECRET == "night-shift-deterministic-jwt-secret-2026":
            logger.warning("JWT_SECRET padrão detectado em produção; configure uma chave exclusiva no .env.prod.")
        if settings.SECRET_KEY == "doccerto-dev-secret-key-change-in-production":
            logger.warning("SECRET_KEY padrão detectada em produção; configure uma chave exclusiva no .env.prod.")
    db_module.init_db(db_module.engine)
    if settings.SEED_ON_STARTUP:
        with Session(db_module.engine) as session:
            run_seed(session, storage_dir=settings.STORAGE_DIR, sample_dir=settings.SAMPLE_DOCS_DIR)
            run_startup_lgpd_sweep(session)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version="2.0.0",
        description="Portal B2B Zero-Cobrança multi-tenant com pré-validação determinística, revisão assistida e expurgo LGPD",
        debug=settings.DEBUG,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    app.include_router(auth_router)
    app.include_router(payments_router)
    app.include_router(templates_router)
    app.include_router(requests_router)
    app.include_router(lgpd_router)
    app.include_router(portal_router)

    @app.get("/health", tags=["Health"])
    @app.get("/api/health", tags=["Health"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/api/demo/seed", tags=["Demo"])
    def trigger_seed(session: Session = Depends(get_session)) -> dict:
        cfg = get_settings()
        return run_seed(session, storage_dir=cfg.STORAGE_DIR, sample_dir=cfg.SAMPLE_DOCS_DIR)

    return app


app = create_app()
