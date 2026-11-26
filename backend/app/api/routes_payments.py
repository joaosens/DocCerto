"""Checkout Mercado Pago (Pix Transparente + Checkout Pro Cartão), Webhook HMAC-SHA256 e Paywall."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
from decimal import Decimal
from io import BytesIO
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from PIL import Image, ImageDraw
from sqlmodel import Session, select

from app.config import get_settings
from app.db import get_session
from app.models.entities import AnalystUser, Tenant, utcnow
from app.modules.auth.security import get_current_analyst
from app.schemas.api import (
    CheckoutCardRequest,
    CheckoutCardResponse,
    CheckoutPixRequest,
    CheckoutPixResponse,
    PaymentStatusRead,
    WebhookAckResponse,
)

router = APIRouter(prefix="/api/payments", tags=["Payments"])

MERCADOPAGO_PAYMENTS_URL = "https://api.mercadopago.com/v1/payments"
MERCADOPAGO_PREFERENCES_URL = "https://api.mercadopago.com/checkout/preferences"


def _to_payment_status(tenant: Tenant) -> PaymentStatusRead:
    is_unlocked = tenant.plan_status == "ACTIVE_PRO"
    price_cents = get_settings().PLAN_PRICE_CENTS
    return PaymentStatusRead(
        tenant_id=tenant.id or 0,
        tenant_name=tenant.name,
        plan_status=tenant.plan_status,
        is_unlocked=is_unlocked,
        plan_price_cents=price_cents,
        payment_provider=tenant.payment_provider,
        external_charge_id=tenant.external_charge_id,
        pix_copy_paste=tenant.pix_copy_paste if not is_unlocked else None,
        pix_qr_base64=tenant.pix_qr_base64 if not is_unlocked else None,
        unlocked_at=tenant.unlocked_at,
    )


def _generate_pix_emv(charge_id: str, amount_cents: int, tenant_name: str) -> str:
    reais = f"{amount_cents // 100}.{amount_cents % 100:02d}"
    merchant = re.sub(r"[^A-Z0-9 ]+", "", (tenant_name or "DOCCERTO").upper())[:20].strip() or "DOCCERTO"
    return (
        f"00020126580014BR.GOV.BCB.PIX0136{charge_id}"
        f"5204000053039865406{reais}5802BR5913{merchant}6009SAO PAULO6304ABCD"
    )


def _generate_qr_png_base64(payload: str) -> str:
    """Gera PNG determinístico em estilo QR Code via Pillow para fallback local sem dependências extras."""
    grid = 21
    scale = 10
    pad = 10
    size = grid * scale + pad * 2
    img = Image.new("RGB", (size, size), (255, 255, 255))
    draw = ImageDraw.Draw(img)

    digest = hashlib.sha256(payload.encode("utf-8")).digest()

    def draw_finder(ox: int, oy: int) -> None:
        for r in range(7):
            for c in range(7):
                is_dark = r in (0, 6) or c in (0, 6) or (2 <= r <= 4 and 2 <= c <= 4)
                if is_dark:
                    x0 = pad + (ox + c) * scale
                    y0 = pad + (oy + r) * scale
                    draw.rectangle([x0, y0, x0 + scale - 1, y0 + scale - 1], fill=(18, 18, 20))

    draw_finder(0, 0)
    draw_finder(grid - 7, 0)
    draw_finder(0, grid - 7)

    bit_idx = 0
    for r in range(grid):
        for c in range(grid):
            in_tl = r < 8 and c < 8
            in_tr = r < 8 and c >= grid - 8
            in_bl = r >= grid - 8 and c < 8
            if in_tl or in_tr or in_bl:
                continue
            byte_val = digest[(bit_idx // 8) % len(digest)]
            is_dark = bool((byte_val >> (bit_idx % 8)) & 1)
            bit_idx += 1
            if is_dark:
                x0 = pad + c * scale
                y0 = pad + r * scale
                draw.rectangle([x0, y0, x0 + scale - 1, y0 + scale - 1], fill=(18, 18, 20))

    buf = BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _build_mp_pix_json(
    *,
    amount_cents: int,
    payer_email: str,
    external_reference: str,
    description: str,
    notification_url: str | None,
) -> bytes:
    """Serializa payload Pix Mercado Pago usando Decimal (zero float)."""
    amount_dec = (Decimal(amount_cents) / Decimal(100)).quantize(Decimal("0.01"))
    amount_literal = format(amount_dec, "f")
    body: dict[str, Any] = {
        "payment_method_id": "pix",
        "description": description,
        "external_reference": external_reference,
        "payer": {"email": payer_email},
    }
    if notification_url:
        body["notification_url"] = notification_url
    rest_json = json.dumps(body, ensure_ascii=False)
    return ('{"transaction_amount": ' + amount_literal + ", " + rest_json[1:]).encode("utf-8")


def _build_mp_preference_json(
    *,
    amount_cents: int,
    title: str,
    payer_email: str,
    external_reference: str,
    back_url: str,
    include_auto_return: bool,
    notification_url: str | None,
) -> bytes:
    """Serializa preferência Mercado Pago Checkout Pro usando Decimal (zero float)."""
    amount_dec = (Decimal(amount_cents) / Decimal(100)).quantize(Decimal("0.01"))
    amount_literal = format(amount_dec, "f")
    item_rest = json.dumps(
        {
            "title": title,
            "quantity": 1,
            "currency_id": "BRL",
        },
        ensure_ascii=False,
    )
    item_raw = '{"unit_price": ' + amount_literal + ", " + item_rest[1:]

    outer_body: dict[str, Any] = {
        "external_reference": external_reference,
        "payer": {"email": payer_email},
        "back_urls": {
            "success": back_url,
            "failure": back_url,
            "pending": back_url,
        },
        "payment_methods": {"installments": 12},
    }
    if include_auto_return:
        outer_body["auto_return"] = "approved"
    if notification_url:
        outer_body["notification_url"] = notification_url

    outer_rest = json.dumps(outer_body, ensure_ascii=False)
    return ('{"items": [' + item_raw + "], " + outer_rest[1:]).encode("utf-8")


def _verify_mp_webhook_auth(
    *,
    secret: str,
    query_token: Optional[str],
    x_signature: Optional[str],
    x_request_id: Optional[str],
    data_id: str,
) -> bool:
    if not secret:
        return False
    if query_token and hmac.compare_digest(query_token, secret):
        return True
    if x_signature and hmac.compare_digest(x_signature, secret):
        return True
    if x_signature:
        ts_val = ""
        v1_val = ""
        for part in x_signature.split(","):
            kv = part.strip().split("=", 1)
            if len(kv) != 2:
                continue
            key, val = kv[0].strip(), kv[1].strip()
            if key == "ts":
                ts_val = val
            elif key == "v1":
                v1_val = val
        if ts_val and v1_val:
            manifest_parts: list[str] = []
            if data_id:
                manifest_parts.append(f"id:{data_id.lower()};")
            if x_request_id:
                manifest_parts.append(f"request-id:{x_request_id};")
            manifest_parts.append(f"ts:{ts_val};")
            manifest = "".join(manifest_parts)
            expected = hmac.new(
                secret.encode("utf-8"),
                manifest.encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()
            if hmac.compare_digest(v1_val.lower(), expected.lower()):
                return True
    return False


def _activate_tenant_pro(
    session: Session,
    tenant: Tenant,
    *,
    provider: str,
    charge_id: str | None = None,
) -> Tenant:
    tenant.plan_status = "ACTIVE_PRO"
    tenant.payment_provider = provider
    if charge_id:
        tenant.external_charge_id = charge_id
    if tenant.unlocked_at is None:
        tenant.unlocked_at = utcnow()
    session.add(tenant)
    session.commit()
    session.refresh(tenant)
    return tenant


@router.get("/status", response_model=PaymentStatusRead)
def get_payment_status(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> PaymentStatusRead:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")
    return _to_payment_status(tenant)


@router.post("/checkout-pix", response_model=CheckoutPixResponse)
async def create_pix_checkout(
    payload: CheckoutPixRequest | None = None,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CheckoutPixResponse:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")

    settings = get_settings()
    amount_cents = settings.PLAN_PRICE_CENTS
    if tenant.plan_status == "ACTIVE_PRO":
        return CheckoutPixResponse(
            tenant_id=tenant.id or 0,
            plan_status="ACTIVE_PRO",
            payment_provider=tenant.payment_provider or "MERCADOPAGO",
            external_charge_id=tenant.external_charge_id or f"paid_tenant_{tenant.id}",
            amount_cents=amount_cents,
            pix_copy_paste=tenant.pix_copy_paste or "",
            pix_qr_base64=tenant.pix_qr_base64,
        )

    mp_token = (settings.MERCADOPAGO_ACCESS_TOKEN or "").strip()
    payer_email = ((payload.payer_email if payload else None) or analyst.email or "").strip() or "contato@senslabs.com.br"
    ext_ref = f"tenant_{tenant.id}"

    if mp_token:
        notification_url: str | None = None
        if settings.backend_url.lower().startswith("https://"):
            wh_secret = (settings.MERCADOPAGO_WEBHOOK_SECRET or "").strip()
            notification_url = (
                f"{settings.backend_url}/api/payments/webhook?token={wh_secret}"
                if wh_secret
                else f"{settings.backend_url}/api/payments/webhook"
            )
        idempotency_key = f"doccerto-{ext_ref}-{secrets.token_hex(4)}"
        payload_bytes = _build_mp_pix_json(
            amount_cents=amount_cents,
            payer_email=payer_email,
            external_reference=ext_ref,
            description=f"DocCerto Plano Pro B2B - {tenant.name}"[:250],
            notification_url=notification_url,
        )
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.post(
                    MERCADOPAGO_PAYMENTS_URL,
                    headers={
                        "Authorization": f"Bearer {mp_token}",
                        "X-Idempotency-Key": idempotency_key,
                        "Content-Type": "application/json",
                    },
                    content=payload_bytes,
                )
            if resp.status_code < 400:
                mp_data = resp.json()
                charge_id = str(mp_data.get("id") or "").strip() if isinstance(mp_data, dict) else ""
                poi = mp_data.get("point_of_interaction") if isinstance(mp_data, dict) else None
                tx_data = poi.get("transaction_data") if isinstance(poi, dict) else None
                pix_code = str(tx_data.get("qr_code") or "").strip() if isinstance(tx_data, dict) else ""
                pix_qr_b64 = (
                    str(tx_data.get("qr_code_base64") or "").strip() or None
                    if isinstance(tx_data, dict)
                    else None
                )
                if charge_id and pix_code:
                    tenant.plan_status = "PENDING_PIX"
                    tenant.plan_price_cents = amount_cents
                    tenant.payment_provider = "MERCADOPAGO"
                    tenant.external_charge_id = charge_id
                    tenant.pix_copy_paste = pix_code
                    tenant.pix_qr_base64 = pix_qr_b64 or _generate_qr_png_base64(pix_code)
                    session.add(tenant)
                    session.commit()
                    session.refresh(tenant)
                    return CheckoutPixResponse(
                        tenant_id=tenant.id or 0,
                        plan_status=tenant.plan_status,
                        payment_provider="MERCADOPAGO",
                        external_charge_id=charge_id,
                        amount_cents=amount_cents,
                        pix_copy_paste=pix_code,
                        pix_qr_base64=tenant.pix_qr_base64,
                    )
            if settings.is_production:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Mercado Pago recusou a criação do pagamento Pix (HTTP {resp.status_code}).",
                )
        except httpx.HTTPError as exc:
            if settings.is_production:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Falha de comunicação ao gerar cobrança Pix no Mercado Pago.",
                ) from exc

    if settings.is_production:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gateway Pix Mercado Pago não configurado em produção (MERCADOPAGO_ACCESS_TOKEN ausente).",
        )

    price_changed = tenant.plan_price_cents != amount_cents
    charge_id = tenant.external_charge_id or f"pay_mp_{secrets.token_hex(6)}"
    pix_code = (
        _generate_pix_emv(charge_id, amount_cents, tenant.name)
        if price_changed or not tenant.pix_copy_paste
        else tenant.pix_copy_paste
    )
    qr_b64 = (
        _generate_qr_png_base64(pix_code)
        if price_changed or not tenant.pix_qr_base64
        else tenant.pix_qr_base64
    )

    tenant.plan_status = "PENDING_PIX"
    tenant.plan_price_cents = amount_cents
    tenant.payment_provider = "MERCADOPAGO"
    tenant.external_charge_id = charge_id
    tenant.pix_copy_paste = pix_code
    tenant.pix_qr_base64 = qr_b64
    session.add(tenant)
    session.commit()
    session.refresh(tenant)

    return CheckoutPixResponse(
        tenant_id=tenant.id or 0,
        plan_status=tenant.plan_status,
        payment_provider="MERCADOPAGO",
        external_charge_id=charge_id,
        amount_cents=amount_cents,
        pix_copy_paste=pix_code,
        pix_qr_base64=qr_b64,
    )


@router.post("/checkout-card", response_model=CheckoutCardResponse)
async def create_card_checkout(
    payload: CheckoutCardRequest | None = None,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> CheckoutCardResponse:
    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")

    settings = get_settings()
    amount_cents = settings.PLAN_PRICE_CENTS
    back_url = settings.frontend_url.rstrip("/") or "http://localhost:3000"

    if tenant.plan_status == "ACTIVE_PRO":
        return CheckoutCardResponse(
            tenant_id=tenant.id or 0,
            plan_status="ACTIVE_PRO",
            payment_provider=tenant.payment_provider or "MERCADOPAGO",
            preference_id=tenant.external_charge_id or f"paid_tenant_{tenant.id}",
            amount_cents=amount_cents,
            checkout_url=back_url,
        )

    mp_token = (settings.MERCADOPAGO_ACCESS_TOKEN or "").strip()
    if not mp_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Checkout Pro Mercado Pago indisponível: MERCADOPAGO_ACCESS_TOKEN não configurado.",
        )

    payer_email = ((payload.payer_email if payload else None) or analyst.email or "").strip() or "contato@senslabs.com.br"
    notification_url: str | None = None
    if settings.backend_url.lower().startswith("https://"):
        wh_secret = (settings.MERCADOPAGO_WEBHOOK_SECRET or "").strip()
        notification_url = (
            f"{settings.backend_url}/api/payments/webhook?token={wh_secret}"
            if wh_secret
            else f"{settings.backend_url}/api/payments/webhook"
        )

    payload_bytes = _build_mp_preference_json(
        amount_cents=amount_cents,
        title=f"DocCerto Plano Pro B2B - {tenant.name}"[:250],
        payer_email=payer_email,
        external_reference=f"tenant_{tenant.id}",
        back_url=back_url,
        include_auto_return=back_url.lower().startswith("https://"),
        notification_url=notification_url,
    )

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                MERCADOPAGO_PREFERENCES_URL,
                headers={
                    "Authorization": f"Bearer {mp_token}",
                    "Content-Type": "application/json",
                },
                content=payload_bytes,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Falha de comunicação ao gerar Checkout Pro no Mercado Pago.",
        ) from exc

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Mercado Pago recusou a preferência Checkout Pro (HTTP {resp.status_code}).",
        )

    mp_data = resp.json()
    preference_id = str(mp_data.get("id") or "").strip() if isinstance(mp_data, dict) else ""
    checkout_url = (
        str(mp_data.get("init_point") or mp_data.get("sandbox_init_point") or "").strip()
        if isinstance(mp_data, dict)
        else ""
    )
    if not preference_id or not checkout_url:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Mercado Pago não retornou preferência ou URL de checkout válida.",
        )

    tenant.plan_status = "PENDING_CARD"
    tenant.plan_price_cents = amount_cents
    tenant.payment_provider = "MERCADOPAGO"
    if not tenant.external_charge_id:
        tenant.external_charge_id = preference_id
    session.add(tenant)
    session.commit()
    session.refresh(tenant)

    return CheckoutCardResponse(
        tenant_id=tenant.id or 0,
        plan_status=tenant.plan_status,
        payment_provider="MERCADOPAGO",
        preference_id=preference_id,
        amount_cents=amount_cents,
        checkout_url=checkout_url,
    )


@router.post("/simulate-confirm", response_model=PaymentStatusRead)
def simulate_payment_confirmation(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> PaymentStatusRead:
    settings = get_settings()
    if settings.is_production:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Simulação de pagamento desabilitada em produção.",
        )

    tenant = session.get(Tenant, analyst.tenant_id)
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant não encontrado.")

    charge_id = tenant.external_charge_id or f"pix_sim_{secrets.token_hex(5)}"
    _activate_tenant_pro(session, tenant, provider="MERCADOPAGO_PIX_SIM", charge_id=charge_id)
    return _to_payment_status(tenant)


@router.post("/webhook", response_model=WebhookAckResponse)
async def mercadopago_webhook(
    request: Request,
    token: Optional[str] = Query(default=None),
    data_id: Optional[str] = Query(default=None, alias="data.id"),
    topic_id: Optional[str] = Query(default=None, alias="id"),
    x_signature: Optional[str] = Header(default=None),
    x_request_id: Optional[str] = Header(default=None),
    session: Session = Depends(get_session),
) -> WebhookAckResponse:
    raw_body = await request.body()
    body: dict[str, Any] = {}
    if raw_body:
        try:
            parsed = json.loads(raw_body)
            if isinstance(parsed, dict):
                body = parsed
        except ValueError:
            body = {}

    data_section = body.get("data") if isinstance(body.get("data"), dict) else {}
    body_data_id = str(data_section.get("id") or "").strip()

    settings = get_settings()
    mp_wh_secret = (settings.MERCADOPAGO_WEBHOOK_SECRET or "").strip()
    if not mp_wh_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="MERCADOPAGO_WEBHOOK_SECRET não configurado.",
        )

    if not _verify_mp_webhook_auth(
        secret=mp_wh_secret,
        query_token=token,
        x_signature=x_signature,
        x_request_id=x_request_id,
        data_id=(data_id or body_data_id),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Assinatura/token do webhook Mercado Pago inválido.",
        )

    mp_type = str(body.get("type") or body.get("topic") or "").strip().lower()
    mp_action = str(body.get("action") or "").strip().lower()
    if mp_type and mp_type != "payment" and not mp_action.startswith("payment."):
        return WebhookAckResponse(received=True, payment_status="IGNORED")

    mp_payment_id = str(
        body_data_id
        or (data_id or "").strip()
        or body.get("id")
        or (topic_id or "").strip()
        or ""
    ).strip()
    if not mp_payment_id:
        return WebhookAckResponse(received=True, payment_status="IGNORED")

    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", mp_payment_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Identificador de pagamento inválido.",
        )

    mp_token = (settings.MERCADOPAGO_ACCESS_TOKEN or "").strip()
    if not mp_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="MERCADOPAGO_ACCESS_TOKEN não configurado.",
        )

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            mp_resp = await client.get(
                f"{MERCADOPAGO_PAYMENTS_URL}/{mp_payment_id}",
                headers={"Authorization": f"Bearer {mp_token}"},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Falha ao consultar status do pagamento no Mercado Pago.",
        ) from exc

    if mp_resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Mercado Pago retornou erro ao consultar pagamento (HTTP {mp_resp.status_code}).",
        )

    mp_payment = mp_resp.json()
    mp_status = str(mp_payment.get("status") or "").strip().lower()
    external_ref = str(mp_payment.get("external_reference") or "").strip()
    confirmed_charge_id = str(mp_payment.get("id") or mp_payment_id).strip()

    if mp_status != "approved":
        return WebhookAckResponse(
            received=True,
            payment_status=mp_status.upper() or "PENDING",
        )

    tenant: Tenant | None = None
    if external_ref.startswith("tenant_") and external_ref[7:].isdigit():
        tenant = session.get(Tenant, int(external_ref[7:]))
    if tenant is None and confirmed_charge_id:
        tenant = session.exec(
            select(Tenant).where(Tenant.external_charge_id == confirmed_charge_id)
        ).first()
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tenant referenciado no webhook Mercado Pago não encontrado.",
        )

    _activate_tenant_pro(
        session,
        tenant,
        provider="MERCADOPAGO",
        charge_id=confirmed_charge_id or None,
    )
    return WebhookAckResponse(
        received=True,
        payment_status="ACTIVE_PRO",
        tenant_id=tenant.id,
    )
