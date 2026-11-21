import datetime
import zipfile
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader, PdfWriter
from sqlalchemy import text
from sqlmodel import Session, select

from app import db as db_module
from app.config import get_settings
from app.main import create_app
from app.models.entities import CollectionRequest, LgpdPurgeLog, SubmittedItem

SAMPLE_DOCS_DIR = Path(__file__).resolve().parents[2] / "sample_docs"


@pytest.fixture()
def app_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "test_v2_doccerto.db"
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    monkeypatch.setenv("STORAGE_DIR", str(storage_dir))
    get_settings.cache_clear()

    test_engine = db_module.build_engine(f"sqlite:///{db_path.as_posix()}")
    monkeypatch.setattr(db_module, "engine", test_engine)

    def _override_get_session():
        with Session(test_engine) as session:
            yield session

    app = create_app()
    app.dependency_overrides[db_module.get_session] = _override_get_session

    with TestClient(app) as tc:
        yield tc, test_engine, storage_dir

    get_settings.cache_clear()


def _auth_headers(client: TestClient, tenant_slug: str) -> dict[str, str]:
    resp = client.post("/api/auth/demo-login", json={"tenant_slug": tenant_slug})
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_unauthenticated_401_and_strict_multi_tenant_isolation(app_ctx) -> None:
    client, _engine, _storage = app_ctx

    # 1. Rotas administrativas bloqueadas sem token (HTTP 401)
    for method, url in (
        ("GET", "/api/auth/me"),
        ("GET", "/api/templates"),
        ("GET", "/api/requests"),
        ("GET", "/api/requests/1"),
        ("GET", "/api/requests/1/whatsapp-reminder"),
        ("GET", "/api/lgpd/policy"),
        ("POST", "/api/lgpd/purge-expired"),
    ):
        resp = client.request(method, url)
        assert resp.status_code == 401, f"{method} {url} deveria retornar 401, retornou {resp.status_code}"

    # Login por e-mail/senha (válido e inválido)
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "demo@doccerto.com.br", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    ok_login = client.post(
        "/api/auth/login",
        json={"email": "demo@doccerto.com.br", "password": "demo123"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["tenant"]["slug"] == "exata-contabil"

    h1 = _auth_headers(client, "exata-contabil")
    h2 = _auth_headers(client, "horizonte-imoveis")

    # 2. Templates isolados por tenant
    t1_templates = client.get("/api/templates", headers=h1).json()
    t2_templates = client.get("/api/templates", headers=h2).json()
    t1_slugs = {t["slug"] for t in t1_templates}
    t2_slugs = {t["slug"] for t in t2_templates}
    assert "locacao-imobiliaria-express" in t1_slugs
    assert "locacao-residencial-horizonte" not in t1_slugs
    assert t2_slugs == {"locacao-residencial-horizonte"}

    # Tenant 1 não pode criar solicitação usando template do Tenant 2
    t2_tpl_id = t2_templates[0]["id"]
    cross_create = client.post(
        "/api/requests",
        headers=h1,
        json={
            "template_id": t2_tpl_id,
            "client_name": "Tentativa Cross Tenant",
            "client_email_or_phone": "(11) 99999-0000",
            "target_tax_id": "529.982.247-25",
        },
    )
    assert cross_create.status_code == 404

    # 3. Solicitações isoladas por tenant (inclusive mesmo protocol_code COL-2026-0001)
    r1_list = client.get("/api/requests", headers=h1).json()["items"]
    r2_list = client.get("/api/requests", headers=h2).json()["items"]
    assert any(r["protocol_code"] == "COL-2026-0001" for r in r1_list)
    assert any(r["protocol_code"] == "COL-2026-0001" for r in r2_list)

    r1_id = r1_list[0]["id"]
    r2_id = r2_list[0]["id"]
    assert {r["id"] for r in r1_list}.isdisjoint({r["id"] for r in r2_list})

    # Acesso cross-tenant deve retornar 404
    assert client.get(f"/api/requests/{r2_id}", headers=h1).status_code == 404
    assert client.get(f"/api/requests/{r1_id}", headers=h2).status_code == 404
    assert client.get(f"/api/requests/{r1_id}/export-zip", headers=h2).status_code == 404
    assert client.get(f"/api/requests/{r1_id}/whatsapp-reminder", headers=h2).status_code == 404
    assert client.post(f"/api/requests/{r1_id}/purge-files", headers=h2).status_code == 404
    assert (
        client.patch(
            f"/api/requests/{r1_id}/status",
            headers=h2,
            json={"status": "COMPLETED_ARCHIVED"},
        ).status_code
        == 404
    )

    # Token via ?access_token= funciona para preview e exportação ZIP
    t2_token = h2["Authorization"].split(" ", 1)[1]
    zip_query = client.get(f"/api/requests/{r2_id}/export-zip?access_token={t2_token}")
    assert zip_query.status_code == 200


def test_scanned_pdf_blank_blurry_and_assisted_review_workflow(app_ctx) -> None:
    client, _engine, _storage = app_ctx
    h1 = _auth_headers(client, "exata-contabil")

    templates = client.get("/api/templates", headers=h1).json()
    locacao = next(t for t in templates if t["slug"] == "locacao-imobiliaria-express")
    rules = {r["code"]: r for r in locacao["rules"]}

    req_resp = client.post(
        "/api/requests",
        headers=h1,
        json={
            "template_id": locacao["id"],
            "client_name": "Bruno Scan Teste",
            "client_email_or_phone": "(11) 98888-7766",
            "target_tax_id": "529.982.247-25",
        },
    )
    assert req_resp.status_code == 201
    req = req_resp.json()
    req_id = req["id"]
    token = req["public_token"]

    r_doc = rules["DOC_IDENTIDADE"]["id"]
    r_addr = rules["COMP_ENDERECO"]["id"]
    r_cnd = rules["CND_FEDERAL"]["id"]

    # 1. PDF em branco (0 texto, 0 imagens) -> 422 PDF_EMPTY_OR_UNREADABLE
    blank_writer = PdfWriter()
    blank_writer.add_blank_page(width=595, height=842)
    blank_buf = BytesIO()
    blank_writer.write(blank_buf)

    blank_resp = client.post(
        f"/api/public/c/{token}/rules/{r_addr}/upload",
        files={"file": ("em_branco.pdf", blank_buf.getvalue(), "application/pdf")},
    )
    assert blank_resp.status_code == 422
    assert blank_resp.json()["rejection_code"] == "PDF_EMPTY_OR_UNREADABLE"

    # 2. PDF escaneado borrado -> 422 IMAGE_BLURRY
    blurry_scan_bytes = (SAMPLE_DOCS_DIR / "scan_pdf_borrado_invalido.pdf").read_bytes()
    blurry_resp = client.post(
        f"/api/public/c/{token}/rules/{r_addr}/upload",
        files={"file": ("scan_pdf_borrado_invalido.pdf", blurry_scan_bytes, "application/pdf")},
    )
    assert blurry_resp.status_code == 422
    assert blurry_resp.json()["rejection_code"] == "IMAGE_BLURRY"

    # Completa os outros 2 itens normalmente primeiro
    assert (
        client.post(
            f"/api/public/c/{token}/rules/{r_doc}/upload",
            files={"file": ("rg.jpg", (SAMPLE_DOCS_DIR / "rg_nitido_valido.jpg").read_bytes(), "image/jpeg")},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/public/c/{token}/rules/{r_cnd}/upload",
            files={"file": ("cnd.pdf", (SAMPLE_DOCS_DIR / "certidao_negativa_valida.pdf").read_bytes(), "application/pdf")},
        ).status_code
        == 200
    )

    # 3. PDF escaneado nítido sem camada de texto -> 200 PENDING_ASSISTED_REVIEW
    crisp_scan_bytes = (SAMPLE_DOCS_DIR / "scan_pdf_nitido_sem_texto.pdf").read_bytes()
    scan_ok = client.post(
        f"/api/public/c/{token}/rules/{r_addr}/upload",
        files={"file": ("scan_pdf_nitido_sem_texto.pdf", crisp_scan_bytes, "application/pdf")},
    )
    assert scan_ok.status_code == 200
    scan_json = scan_ok.json()
    assert scan_json["passed"] is True
    assert scan_json["requires_assisted_review"] is True
    assert scan_json["rejection_code"] == "SCANNED_PDF_ASSISTED_REVIEW"
    assert scan_json["item"]["status"] == "PENDING_ASSISTED_REVIEW"
    assert scan_json["request_completed"] is False
    assert scan_json["request_status"] == "PENDING_ASSISTED_REVIEW"

    # Analista consegue visualizar preview do PDF em revisão assistida
    preview_pending = client.get(f"/api/requests/{req_id}/items/{r_addr}/file", headers=h1)
    assert preview_pending.status_code == 200
    assert preview_pending.content.startswith(b"%PDF-")

    # 4. Analista recusa PDF escaneado (REJECT)
    reject_resp = client.post(
        f"/api/requests/{req_id}/items/{r_addr}/review",
        headers=h1,
        json={"action": "REJECT", "reason_ptbr": "Foto cortou o endereço do titular."},
    )
    assert reject_resp.status_code == 200
    rejected_detail = reject_resp.json()
    assert rejected_detail["status"] == "PENDING_CLIENT"
    addr_item = next(i for i in rejected_detail["items"] if i["rule"]["id"] == r_addr)
    assert addr_item["status"] == "MISSING"
    assert any(log["rejection_code"] == "ANALYST_REJECTED_SCAN" for log in rejected_detail["validation_logs"])

    # 5. Cliente reenvia scan nítido e analista aprova (APPROVE)
    reupload = client.post(
        f"/api/public/c/{token}/rules/{r_addr}/upload",
        files={"file": ("scan_pdf_nitido_sem_texto.pdf", crisp_scan_bytes, "application/pdf")},
    )
    assert reupload.status_code == 200
    assert reupload.json()["item"]["status"] == "PENDING_ASSISTED_REVIEW"

    approve_resp = client.post(
        f"/api/requests/{req_id}/items/{r_addr}/review",
        headers=h1,
        json={"action": "APPROVE", "reason_ptbr": "Conferido visualmente pelo analista."},
    )
    assert approve_resp.status_code == 200
    approved_detail = approve_resp.json()
    assert approved_detail["status"] == "READY_FOR_REVIEW"
    approved_addr = next(i for i in approved_detail["items"] if i["rule"]["id"] == r_addr)
    assert approved_addr["status"] == "VALIDATED"


def test_lgpd_auto_and_manual_purge_preserves_sha256_and_certificate(app_ctx) -> None:
    client, engine, _storage = app_ctx
    h1 = _auth_headers(client, "exata-contabil")

    # Localiza COL-2026-0001 (já possui 3 arquivos físicos no disco)
    reqs = client.get("/api/requests", headers=h1).json()["items"]
    col1 = next(r for r in reqs if r["protocol_code"] == "COL-2026-0001")
    req1_id = col1["id"]

    detail_before = client.get(f"/api/requests/{req1_id}", headers=h1).json()
    expected_hashes = {
        item["canonical_filename"]: item["file_sha256"]
        for item in detail_before["items"]
        if item["file_sha256"]
    }
    assert len(expected_hashes) == 3

    with Session(engine) as session:
        stored_paths = [
            Path(item.stored_path)
            for item in session.exec(select(SubmittedItem).where(SubmittedItem.request_id == req1_id)).all()
            if item.stored_path
        ]
    assert len(stored_paths) == 3
    for p in stored_paths:
        assert p.exists()

    # Atualiza política LGPD (verifica recálculo de expires_at)
    pol_upd = client.put(
        "/api/lgpd/policy",
        headers=h1,
        json={"lgpd_retention_days": 15, "lgpd_auto_purge": True},
    )
    assert pol_upd.status_code == 200
    assert pol_upd.json()["lgpd_retention_days"] == 15

    # Simula vencimento de COL-2026-0001 para acionar auto-expurgo no GET /api/requests
    with Session(engine) as session:
        db_req = session.get(CollectionRequest, req1_id)
        assert db_req is not None
        db_req.expires_at = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)
        session.add(db_req)
        session.commit()

    # GET /api/requests dispara run_lgpd_purge automaticamente (lgpd_auto_purge=True)
    list_after = client.get("/api/requests", headers=h1)
    assert list_after.status_code == 200
    col1_after = next(r for r in list_after.json()["items"] if r["id"] == req1_id)
    assert col1_after["files_purged_at"] is not None

    # Arquivos físicos removidos do disco
    for p in stored_paths:
        assert not p.exists()

    # Preview retorna 410 Gone
    first_rule_id = detail_before["items"][0]["rule"]["id"]
    preview_gone = client.get(f"/api/requests/{req1_id}/items/{first_rule_id}/file", headers=h1)
    assert preview_gone.status_code == 410

    # Hashes SHA-256 preservados no LgpdPurgeLog e na política LGPD
    pol_after = client.get("/api/lgpd/policy", headers=h1).json()
    assert pol_after["total_purged_files"] == 3
    assert pol_after["total_bytes_freed"] > 0
    logged_hashes = {log["canonical_filename"]: log["preserved_sha256"] for log in pol_after["purge_logs"]}
    assert logged_hashes == expected_hashes

    # Exportar ZIP após expurgo omite binários e inclui certificado com SHA-256 e [EXPURGADO LGPD]
    zip_resp = client.get(f"/api/requests/{req1_id}/export-zip", headers=h1)
    assert zip_resp.status_code == 200
    with zipfile.ZipFile(BytesIO(zip_resp.content)) as zf:
        names = set(zf.namelist())
        assert names == {"00_CERTIFICADO_CONFORMIDADE.pdf"}
        cert_bytes = zf.read("00_CERTIFICADO_CONFORMIDADE.pdf")
        cert_text = "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(cert_bytes)).pages)
        assert "[EXPURGADO LGPD]" in cert_text
        for sha in expected_hashes.values():
            assert sha in cert_text

    # Também testa expurgo manual em COL-2026-0002
    col2 = next(r for r in list_after.json()["items"] if r["protocol_code"] == "COL-2026-0002")
    manual_purge = client.post(f"/api/requests/{col2['id']}/purge-files", headers=h1)
    assert manual_purge.status_code == 200
    assert manual_purge.json()["purged_files_count"] == 1
    with Session(engine) as session:
        logs_col2 = session.exec(select(LgpdPurgeLog).where(LgpdPurgeLog.request_id == col2["id"])).all()
        assert len(logs_col2) == 1
        assert logs_col2[0].trigger_mode == "MANUAL_ANALYST"


def test_whatsapp_reminder_endpoint_returns_pending_items_rejections_and_url(app_ctx) -> None:
    client, _engine, _storage = app_ctx
    h1 = _auth_headers(client, "exata-contabil")

    reqs = client.get("/api/requests", headers=h1).json()["items"]
    rafael = next(r for r in reqs if r["protocol_code"] == "COL-2026-0002")

    resp = client.get(
        f"/api/requests/{rafael['id']}/whatsapp-reminder",
        headers=h1,
        params={"portal_base_url": "https://portal.doccerto.com.br"},
    )
    assert resp.status_code == 200
    data = resp.json()

    assert data["public_portal_url"] == f"https://portal.doccerto.com.br/c/{rafael['public_token']}"
    assert data["whatsapp_url"].startswith("https://wa.me/5511987654321?text=")
    assert len(data["pending_items"]) == 2
    pending_codes = {item["rule_code"] for item in data["pending_items"]}
    assert pending_codes == {"COMP_RESIDENCIA", "CERTIDAO_REGULARIDADE_CPF"}

    # Inclui últimos motivos de rejeição para cada item pendente
    by_code = {item["rule_code"]: item for item in data["pending_items"]}
    assert by_code["COMP_RESIDENCIA"]["latest_rejection_code"] == "PDF_PASSWORD_PROTECTED"
    assert by_code["CERTIDAO_REGULARIDADE_CPF"]["latest_rejection_code"] == "TAX_ID_MISMATCH"
    assert len(data["rejected_attempts_summary"]) == 2
    assert f"/c/{rafael['public_token']}" in data["message_ptbr"]
    assert "COMP_RESIDENCIA" in str(data) or "Comprovante de Endereço" in data["message_ptbr"]


def test_legacy_sqlite_schema_upgrades_cleanly(tmp_path: Path) -> None:
    legacy_db = tmp_path / "legacy_v01.db"
    eng = db_module.build_engine(f"sqlite:///{legacy_db.as_posix()}")
    with eng.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE playbook_templates (id INTEGER PRIMARY KEY, slug VARCHAR(120) UNIQUE, name VARCHAR(160), sector VARCHAR(40), description VARCHAR(500), is_active BOOLEAN)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO playbook_templates (id, slug, name, sector, description, is_active) VALUES (1, 'old', 'Old', 'CONTABIL', 'Old', 1)"
            )
        )

    db_module.init_db(eng)
    with Session(eng) as session:
        summary = db_module.engine  # no-op ref
        assert summary is not None
        from app.seed import run_seed

        res = run_seed(session, storage_dir=tmp_path / "st", sample_dir=SAMPLE_DOCS_DIR)
        assert res["seeded"] is True
        assert res["tenants_count"] == 2


def test_signup_creates_isolated_tenant_and_default_template(app_ctx) -> None:
    client, _engine, _storage = app_ctx

    bad_cnpj = client.post(
        "/api/auth/signup",
        json={
            "company_name": "Empresa Teste Inválida",
            "cnpj": "11.111.111/1111-11",
            "sector": "RH_ADMISSAO",
            "full_name": "Carla Analista",
            "email": "carla@invalida.com.br",
            "password": "segredo123",
        },
    )
    assert bad_cnpj.status_code == 422

    ok_signup = client.post(
        "/api/auth/signup",
        json={
            "company_name": "Atlas Recursos Humanos LTDA",
            "cnpj": "11.222.333/0001-81",
            "sector": "RH_ADMISSAO",
            "full_name": "Carla Oliveira",
            "email": "carla@atlasrh.com.br",
            "password": "segredo123",
        },
    )
    assert ok_signup.status_code == 201
    data = ok_signup.json()
    assert data["tenant"]["name"] == "Atlas Recursos Humanos LTDA"
    assert data["tenant"]["slug"] == "atlas-recursos-humanos-ltda"
    assert data["user"]["email"] == "carla@atlasrh.com.br"
    headers = {"Authorization": f"Bearer {data['access_token']}"}

    templates = client.get("/api/templates", headers=headers).json()
    assert len(templates) == 1
    assert templates[0]["slug"] == "admissao-clt-zero-papel"
    assert len(templates[0]["rules"]) == 3

    reqs = client.get("/api/requests", headers=headers).json()["items"]
    assert reqs == []
