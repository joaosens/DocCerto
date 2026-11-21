import zipfile
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app import db as db_module
from app.config import get_settings
from app.main import create_app
from app.modules.pdf_inspector.br_validators import DEMO_CLIENT_CPF

SAMPLE_DOCS_DIR = Path(__file__).resolve().parents[2] / "sample_docs"


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "test_doccerto.db"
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
        login_resp = tc.post("/api/auth/demo-login", json={"tenant_slug": "exata-contabil"})
        assert login_resp.status_code == 200
        access_token = login_resp.json()["access_token"]
        tc.headers.update({"Authorization": f"Bearer {access_token}"})
        yield tc

    get_settings.cache_clear()


def test_e2e_portal_validation_rejection_completion_and_zip_export(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    # Templates semeados no startup
    tpl_resp = client.get("/api/templates")
    assert tpl_resp.status_code == 200
    templates = tpl_resp.json()
    assert len(templates) == 3
    locacao = next(t for t in templates if t["slug"] == "locacao-imobiliaria-express")
    rules_by_code = {r["code"]: r for r in locacao["rules"]}

    # 1. Rejeitar criação com CPFs inválidos (Módulo-11 e dígitos repetidos)
    for bad_cpf in ("123.456.789-00", "111.111.111-11"):
        bad_resp = client.post(
            "/api/requests",
            json={
                "template_id": locacao["id"],
                "client_name": "Cliente Teste",
                "client_email_or_phone": "teste@exemplo.com",
                "target_tax_id": bad_cpf,
            },
        )
        assert bad_resp.status_code == 422

    # 2. Criar solicitação válida para o CPF 529.982.247-25
    create_resp = client.post(
        "/api/requests",
        json={
            "template_id": locacao["id"],
            "client_name": "Mariana Teste E2E",
            "client_email_or_phone": "mariana.e2e@exemplo.com",
            "target_tax_id": "529.982.247-25",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    request_id = created["id"]
    token = created["public_token"]
    assert created["status"] == "PENDING_CLIENT"
    assert created["target_tax_id"] == DEMO_CLIENT_CPF

    # 3. Subir 3 arquivos inválidos no portal público
    r_id_doc = rules_by_code["DOC_IDENTIDADE"]["id"]
    r_id_addr = rules_by_code["COMP_ENDERECO"]["id"]
    r_id_cnd = rules_by_code["CND_FEDERAL"]["id"]

    resp_blur = client.post(
        f"/api/public/c/{token}/rules/{r_id_doc}/upload",
        files={
            "file": (
                "rg_borrado_invalido.jpg",
                (SAMPLE_DOCS_DIR / "rg_borrado_invalido.jpg").read_bytes(),
                "image/jpeg",
            )
        },
    )
    assert resp_blur.status_code == 422
    assert resp_blur.json()["passed"] is False
    assert resp_blur.json()["rejection_code"] == "IMAGE_BLURRY"

    resp_pwd = client.post(
        f"/api/public/c/{token}/rules/{r_id_addr}/upload",
        files={
            "file": (
                "fatura_protegida_senha.pdf",
                (SAMPLE_DOCS_DIR / "fatura_protegida_senha.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert resp_pwd.status_code == 422
    assert resp_pwd.json()["passed"] is False
    assert resp_pwd.json()["rejection_code"] == "PDF_PASSWORD_PROTECTED"

    resp_exp = client.post(
        f"/api/public/c/{token}/rules/{r_id_addr}/upload",
        files={
            "file": (
                "comprovante_vencido_2023.pdf",
                (SAMPLE_DOCS_DIR / "comprovante_vencido_2023.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert resp_exp.status_code == 422
    assert resp_exp.json()["passed"] is False
    assert resp_exp.json()["rejection_code"] == "DOCUMENT_EXPIRED"

    # Conferir contagem exata de 3 bloqueios no painel do analista
    detail_after_blocks = client.get(f"/api/requests/{request_id}")
    assert detail_after_blocks.status_code == 200
    detail_json = detail_after_blocks.json()
    assert detail_json["blocked_attempts_count"] == 3
    rejected_logs = [log for log in detail_json["validation_logs"] if not log["passed"]]
    assert len(rejected_logs) == 3

    # 4. Subir os 3 documentos válidos e comprovar transição automática para READY_FOR_REVIEW
    ok1 = client.post(
        f"/api/public/c/{token}/rules/{r_id_doc}/upload",
        files={
            "file": (
                "rg_nitido_valido.jpg",
                (SAMPLE_DOCS_DIR / "rg_nitido_valido.jpg").read_bytes(),
                "image/jpeg",
            )
        },
    )
    assert ok1.status_code == 200
    assert ok1.json()["passed"] is True
    assert ok1.json()["request_completed"] is False

    ok2 = client.post(
        f"/api/public/c/{token}/rules/{r_id_addr}/upload",
        files={
            "file": (
                "comprovante_residencia_valido.pdf",
                (SAMPLE_DOCS_DIR / "comprovante_residencia_valido.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert ok2.status_code == 200
    assert ok2.json()["passed"] is True
    assert ok2.json()["request_completed"] is False

    ok3 = client.post(
        f"/api/public/c/{token}/rules/{r_id_cnd}/upload",
        files={
            "file": (
                "certidao_negativa_valida.pdf",
                (SAMPLE_DOCS_DIR / "certidao_negativa_valida.pdf").read_bytes(),
                "application/pdf",
            )
        },
    )
    assert ok3.status_code == 200
    assert ok3.json()["passed"] is True
    assert ok3.json()["request_completed"] is True
    assert ok3.json()["request_status"] == "READY_FOR_REVIEW"

    # 5. Exportar e inspecionar o Dossiê .ZIP
    zip_resp = client.get(f"/api/requests/{request_id}/export-zip")
    assert zip_resp.status_code == 200
    assert zip_resp.headers["content-type"].startswith("application/zip")

    with zipfile.ZipFile(BytesIO(zip_resp.content)) as zf:
        names = set(zf.namelist())
        assert "00_CERTIFICADO_CONFORMIDADE.pdf" in names
        assert f"01_DOC_IDENTIDADE_{DEMO_CLIENT_CPF}.jpg" in names
        assert f"02_COMP_ENDERECO_{DEMO_CLIENT_CPF}.pdf" in names
        assert f"03_CND_FEDERAL_{DEMO_CLIENT_CPF}.pdf" in names

        cert_bytes = zf.read("00_CERTIFICADO_CONFORMIDADE.pdf")
        assert cert_bytes.startswith(b"%PDF-")
