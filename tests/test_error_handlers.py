"""
Testes do tratamento global de erros (Fase 1.4).
Cobrem: mapeamento dos erros upstream (404/429/502), catch-all 500 sem
vazamento de detalhes internos, headers CORS no 500, e a proteção
opt-in por ADMIN_TOKEN dos endpoints /api/admin.
"""

import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

from collection.api_client import NotFoundError, RateLimitError, RoyaleAPIError  # noqa: E402
from app.errors import register_exception_handlers  # noqa: E402

ORIGIN = "http://localhost:5173"


@pytest.fixture()
def client() -> TestClient:
    app = FastAPI()
    register_exception_handlers(app, [ORIGIN])

    @app.get("/boom")
    def boom():
        raise RuntimeError("segredo interno do servidor")

    @app.get("/upstream")
    def upstream():
        # As exceções do api_client recebem (status, message)
        raise RoyaleAPIError(503, "GET https://api... falhou com token abc123")

    @app.get("/upstream-404")
    def upstream_404():
        raise NotFoundError(404, "tag XYZ")

    @app.get("/upstream-429")
    def upstream_429():
        raise RateLimitError(429, "throttled")

    return TestClient(app, raise_server_exceptions=False)


def test_erro_upstream_vira_502_sem_vazar_detalhes(client):
    r = client.get("/upstream")
    assert r.status_code == 502
    body = r.json()
    assert body["code"] == "upstream_error"
    assert "token" not in body["detail"]
    assert "abc123" not in r.text


def test_notfound_upstream_vira_404(client):
    r = client.get("/upstream-404")
    assert r.status_code == 404
    assert r.json()["code"] == "upstream_not_found"


def test_ratelimit_upstream_vira_429(client):
    r = client.get("/upstream-429")
    assert r.status_code == 429
    assert r.json()["code"] == "upstream_rate_limited"


def test_excecao_nao_tratada_vira_500_generico(client):
    r = client.get("/boom")
    assert r.status_code == 500
    body = r.json()
    assert body == {"detail": "Erro interno do servidor.", "code": "internal_error"}
    assert "segredo" not in r.text  # nada da exceção original na resposta


def test_500_tem_header_cors_para_origem_permitida(client):
    r = client.get("/boom", headers={"Origin": ORIGIN})
    assert r.status_code == 500
    assert r.headers.get("access-control-allow-origin") == ORIGIN


def test_500_sem_cors_para_origem_desconhecida(client):
    r = client.get("/boom", headers={"Origin": "https://malicioso.example"})
    assert r.status_code == 500
    assert "access-control-allow-origin" not in r.headers


# ── Proteção opt-in do admin (ADMIN_TOKEN) ────────────────────────────────────

def test_admin_aberto_sem_token_configurado(monkeypatch):
    from fastapi import HTTPException
    from app.routes.admin import _require_admin

    monkeypatch.delenv("ADMIN_TOKEN", raising=False)
    # Sem ADMIN_TOKEN configurado, não levanta mesmo sem header
    _require_admin(x_admin_token=None)


def test_admin_bloqueia_com_token_errado(monkeypatch):
    from fastapi import HTTPException
    from app.routes.admin import _require_admin

    monkeypatch.setenv("ADMIN_TOKEN", "s3gr3d0")
    with pytest.raises(HTTPException) as exc_info:
        _require_admin(x_admin_token="errado")
    assert exc_info.value.status_code == 401
    with pytest.raises(HTTPException):
        _require_admin(x_admin_token=None)


def test_admin_libera_com_token_correto(monkeypatch):
    from app.routes.admin import _require_admin

    monkeypatch.setenv("ADMIN_TOKEN", "s3gr3d0")
    _require_admin(x_admin_token="s3gr3d0")  # não levanta


def test_admin_error_esconde_detalhe_sem_token(monkeypatch):
    from app.routes.admin import _admin_error

    monkeypatch.delenv("ADMIN_TOKEN", raising=False)
    out = _admin_error(ValueError("senha do banco: hunter2"), traceback_str="Traceback ...")
    assert out["ok"] is False
    assert "hunter2" not in str(out)
    assert "traceback" not in out


def test_admin_error_mostra_detalhe_com_token(monkeypatch):
    from app.routes.admin import _admin_error

    monkeypatch.setenv("ADMIN_TOKEN", "s3gr3d0")
    out = _admin_error(ValueError("detalhe util"), traceback_str="Traceback ...")
    assert out["ok"] is False
    assert "detalhe util" in out["error"]
    assert out["traceback"] == "Traceback ..."
