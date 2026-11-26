"""Testes do Paywall HTTP 402 e Checkout Mercado Pago (Pix Transparente, Cartão Checkout Pro e Webhook)."""

from __future__ import annotations

import hashlib
import hmac
import json
import zipfile
from decimal import Decimal
from io import BytesIO
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

import app.api.routes_payments as routes_payments_module
from app import db as db_module
from app.config import get_settings
from app.main import create_app


@pytest.fixture()
def mp_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "test_doccerto_mp.db"
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    monkeypatch.setenv("STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("ENV", "development")
    get_settings.cache_clear()

    test_engine = db_module.build_engine(f"sqlite:///{db_path.as_posix()}")
    monkeypatch.setattr(db_module, "engine", test_engine)

    def _override_get_session():
        with Session(test_engine) as session:
            yield session

    app = create_app()
    app.dependency_overrides[db_module.get_session] = _override_get_session

    with TestClient(app) as tc:
        login_resp = tc.post("/api/auth/demo-login", json={"tenant_slug": "exata-contabil"})
        assert login_resp.status_code == 200
        token = login_resp.json()["access_token"]
        tc.headers.update({"Authorization": f"Bearer {token}"})
        yield tc

    get_settings.cache_clear()


def test_paywall_402_pix_card_checkout_and_simulate_unlock(
    mp_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "MERCADOPAGO_ACCESS_TOKEN", "APP_USR-doccerto-test")
    monkeypatch.setattr(settings, "MERCADOPAGO_WEBHOOK_SECRET", "doccerto_wh_secret")

    # 1. Status inicial não desbloqueado
    status_resp = mp_client.get("/api/payments/status")
    assert status_resp.status_code == 200
    st = status_resp.json()
    assert st["is_unlocked"] is False
    assert st["plan_status"] == "TRIAL"
    assert st["plan_price_cents"] == 9700

    # 2. Export ZIP com enforce_paywall=true deve retornar HTTP 402 antes do pagamento
    reqs = mp_client.get("/api/requests").json()["items"]
    req_id = reqs[0]["id"]
    blocked_zip = mp_client.get(f"/api/requests/{req_id}/export-zip?enforce_paywall=true")
    assert blocked_zip.status_code == 402

    # 3. Mock Mercado Pago Pix + Checkout Pro
    captured: list[tuple[str, bytes]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append((str(request.url), request.content))
        if str(request.url).endswith("/v1/payments"):
            return httpx.Response(
                status_code=201,
                json={
                    "id": 888999001,
                    "status": "pending",
                    "point_of_interaction": {
                        "transaction_data": {
                            "qr_code": "00020101021226890014br.gov.bcb.pix2567pix.mercadopago.com/qr/doccerto",
                            "qr_code_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                        }
                    },
                },
            )
        return httpx.Response(
            status_code=201,
            json={
                "id": "pref-doccerto-01",
                "init_point": "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-doccerto-01",
            },
        )

    real_async_client = httpx.AsyncClient
    mock_transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        routes_payments_module.httpx,
        "AsyncClient",
        lambda *args, **kwargs: real_async_client(*args, **{**kwargs, "transport": mock_transport}),
    )

    pix_resp = mp_client.post(
        "/api/payments/checkout-pix",
        json={"payer_email": "financeiro@exata.com.br"},
    )
    assert pix_resp.status_code == 200, pix_resp.text
    pix_data = pix_resp.json()
    assert pix_data["plan_status"] == "PENDING_PIX"
    assert pix_data["external_charge_id"] == "888999001"
    assert pix_data["amount_cents"] == 9700
    assert "pix.mercadopago.com" in pix_data["pix_copy_paste"]
    assert pix_data["pix_qr_base64"]

    pix_req_body = json.loads(captured[0][1])
    assert Decimal(str(pix_req_body["transaction_amount"])) == Decimal("97.00")

    card_resp = mp_client.post(
        "/api/payments/checkout-card",
        json={"payer_email": "financeiro@exata.com.br"},
    )
    assert card_resp.status_code == 200, card_resp.text
    card_data = card_resp.json()
    assert card_data["preference_id"] == "pref-doccerto-01"
    assert "mercadopago.com.br/checkout" in card_data["checkout_url"]

    # 4. Simulação local desbloqueia e libera o download ZIP
    sim_resp = mp_client.post("/api/payments/simulate-confirm")
    assert sim_resp.status_code == 200
    assert sim_resp.json()["is_unlocked"] is True
    assert sim_resp.json()["plan_status"] == "ACTIVE_PRO"

    unlocked_zip = mp_client.get(f"/api/requests/{req_id}/export-zip?enforce_paywall=true")
    assert unlocked_zip.status_code == 200
    with zipfile.ZipFile(BytesIO(unlocked_zip.content)) as zf:
        assert "00_CERTIFICADO_CONFORMIDADE.pdf" in zf.namelist()


def test_mercadopago_webhook_hmac_unlocks_tenant(
    mp_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "MERCADOPAGO_ACCESS_TOKEN", "APP_USR-doccerto-wh")
    monkeypatch.setattr(settings, "MERCADOPAGO_WEBHOOK_SECRET", "doccerto_secret_hmac")

    # Cria um segundo tenant isolado para testar ativação via webhook
    signup = mp_client.post(
        "/api/auth/signup",
        json={
            "company_name": "Contabilidade Webhook Ltda",
            "cnpj": "11.222.333/0001-81",
            "sector": "CONTABIL",
            "full_name": "Lucas Webhook",
            "email": "lucas@webhook.com.br",
            "password": "Password123!",
        },
    )
    assert signup.status_code == 201
    tenant_id = signup.json()["tenant"]["id"]
    tenant_headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            status_code=200,
            json={
                "id": 777666555,
                "status": "approved",
                "external_reference": f"tenant_{tenant_id}",
            },
        )

    real_async_client = httpx.AsyncClient
    mock_transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        routes_payments_module.httpx,
        "AsyncClient",
        lambda *args, **kwargs: real_async_client(*args, **{**kwargs, "transport": mock_transport}),
    )

    ts = "1731990000"
    req_id = "req-doccerto-wh-1"
    manifest = f"id:777666555;request-id:{req_id};ts:{ts};"
    v1_sig = hmac.new(
        b"doccerto_secret_hmac",
        manifest.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    wh = mp_client.post(
        "/api/payments/webhook",
        headers={"x-signature": f"ts={ts},v1={v1_sig}", "x-request-id": req_id},
        json={"type": "payment", "data": {"id": "777666555"}},
    )
    assert wh.status_code == 200, wh.text
    assert wh.json()["payment_status"] == "ACTIVE_PRO"
    assert wh.json()["tenant_id"] == tenant_id

    st_after = mp_client.get("/api/payments/status", headers=tenant_headers).json()
    assert st_after["is_unlocked"] is True
    assert st_after["plan_status"] == "ACTIVE_PRO"


def test_plan_price_cents_env_override_applies_to_status_and_checkouts(
    mp_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("PLAN_PRICE_CENTS", "14900")
    get_settings.cache_clear()
    settings = get_settings()
    monkeypatch.setattr(settings, "MERCADOPAGO_ACCESS_TOKEN", "APP_USR-doccerto-env-price")

    me_resp = mp_client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["tenant"]["plan_price_cents"] == 14900

    st_resp = mp_client.get("/api/payments/status")
    assert st_resp.status_code == 200
    assert st_resp.json()["plan_price_cents"] == 14900

    captured: list[tuple[str, bytes]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append((str(request.url), request.content))
        if str(request.url).endswith("/v1/payments"):
            return httpx.Response(
                status_code=201,
                json={
                    "id": 999111222,
                    "status": "pending",
                    "point_of_interaction": {
                        "transaction_data": {
                            "qr_code": "00020101021226890014br.gov.bcb.pix2567pix.mercadopago.com/qr/envprice",
                            "qr_code_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                        }
                    },
                },
            )
        return httpx.Response(
            status_code=201,
            json={
                "id": "pref-doccerto-env-price",
                "init_point": "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-doccerto-env-price",
            },
        )

    real_async_client = httpx.AsyncClient
    mock_transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        routes_payments_module.httpx,
        "AsyncClient",
        lambda *args, **kwargs: real_async_client(*args, **{**kwargs, "transport": mock_transport}),
    )

    pix_resp = mp_client.post(
        "/api/payments/checkout-pix",
        json={"payer_email": "financeiro@exata.com.br"},
    )
    assert pix_resp.status_code == 200, pix_resp.text
    assert pix_resp.json()["amount_cents"] == 14900
    pix_body = json.loads(captured[0][1])
    assert Decimal(str(pix_body["transaction_amount"])) == Decimal("149.00")

    card_resp = mp_client.post(
        "/api/payments/checkout-card",
        json={"payer_email": "financeiro@exata.com.br"},
    )
    assert card_resp.status_code == 200, card_resp.text
    assert card_resp.json()["amount_cents"] == 14900
    card_body = json.loads(captured[1][1])
    assert Decimal(str(card_body["items"][0]["unit_price"])) == Decimal("149.00")
