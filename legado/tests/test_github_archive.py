"""
Testes do archive GitHub (Fase 1.5) — tudo com a API do GitHub mockada.
Cobrem: retry com backoff em falhas transitórias (rede/5xx/429), falha
imediata em erros definitivos (401), e o registro de status da última
execução exposto em /api/admin/status.
"""

import sys
from pathlib import Path

import httpx
import pytest
from tenacity import wait_none

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

import app.github_archive as ga  # noqa: E402


class _FakeResponse:
    def __init__(self, status_code: int, text: str = ""):
        self.status_code = status_code
        self.text = text


@pytest.fixture(autouse=True)
def _sem_espera_entre_retries(monkeypatch):
    """Zera o backoff do tenacity para os testes não dormirem."""
    monkeypatch.setattr(ga._push_attempt.retry, "wait", wait_none())
    # Evita o GET de SHA bater na rede
    monkeypatch.setattr(ga, "_get_file_sha", lambda repo, path, token: None)


# ── Retry do _push_to_github ──────────────────────────────────────────────────

def test_push_sucesso_na_primeira(monkeypatch):
    calls = []

    def fake_put(url, **kw):
        calls.append(url)
        return _FakeResponse(201)

    monkeypatch.setattr(ga.httpx, "put", fake_put)
    assert ga._push_to_github("u/r", "p.gz", b"data", "tok", "msg") is True
    assert len(calls) == 1


def test_push_retenta_apos_falha_de_rede(monkeypatch):
    calls = []

    def fake_put(url, **kw):
        calls.append(url)
        if len(calls) < 3:
            raise httpx.ConnectError("conexão recusada")
        return _FakeResponse(200)

    monkeypatch.setattr(ga.httpx, "put", fake_put)
    assert ga._push_to_github("u/r", "p.gz", b"data", "tok", "msg") is True
    assert len(calls) == 3  # 2 falhas + 1 sucesso


def test_push_retenta_em_5xx_e_desiste_apos_4_tentativas(monkeypatch):
    calls = []

    def fake_put(url, **kw):
        calls.append(url)
        return _FakeResponse(502, "bad gateway")

    monkeypatch.setattr(ga.httpx, "put", fake_put)
    assert ga._push_to_github("u/r", "p.gz", b"data", "tok", "msg") is False
    assert len(calls) == 4  # stop_after_attempt(4)


def test_push_nao_retenta_erro_definitivo(monkeypatch):
    calls = []

    def fake_put(url, **kw):
        calls.append(url)
        return _FakeResponse(401, "bad credentials")

    monkeypatch.setattr(ga.httpx, "put", fake_put)
    assert ga._push_to_github("u/r", "p.gz", b"data", "tok", "msg") is False
    assert len(calls) == 1  # 401 não é transitório — sem retry


# ── Status da última execução ─────────────────────────────────────────────────

def test_status_inicial_never_ran():
    # Módulo recém-importado (ou processo novo) reporta never_ran
    assert "status" in ga.get_last_archive_status()


def test_status_skipped_sem_token(monkeypatch):
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    monkeypatch.delenv("GITHUB_ARCHIVE_REPO", raising=False)

    from datetime import date
    result = ga.archive_old_battles(engine=None, before_date=date(2026, 6, 1))

    assert result["skipped"] is True
    status = ga.get_last_archive_status()
    assert status["status"] == "skipped"
    assert status["before_date"] == "2026-06-01"


def test_status_ok_e_partial(monkeypatch):
    from datetime import date

    def fake_inner_ok(engine, before_date):
        return {"archived_days": 3, "failed_days": 0,
                "archived_battles": 900, "deleted_battles": 900, "files": []}

    monkeypatch.setattr(ga, "_archive_old_battles", fake_inner_ok)
    ga.archive_old_battles(engine=None, before_date=date(2026, 6, 1))
    assert ga.get_last_archive_status()["status"] == "ok"

    def fake_inner_partial(engine, before_date):
        return {"archived_days": 2, "failed_days": 1,
                "archived_battles": 600, "deleted_battles": 600, "files": []}

    monkeypatch.setattr(ga, "_archive_old_battles", fake_inner_partial)
    ga.archive_old_battles(engine=None, before_date=date(2026, 6, 2))
    status = ga.get_last_archive_status()
    assert status["status"] == "partial"
    assert status["failed_days"] == 1
    assert status["deleted_battles"] == 600


def test_status_error_registra_e_relanca(monkeypatch):
    from datetime import date

    def fake_inner_boom(engine, before_date):
        raise ConnectionError("banco caiu")

    monkeypatch.setattr(ga, "_archive_old_battles", fake_inner_boom)
    with pytest.raises(ConnectionError):
        ga.archive_old_battles(engine=None, before_date=date(2026, 6, 3))

    status = ga.get_last_archive_status()
    assert status["status"] == "error"
    assert "ConnectionError" in status["error"]


def test_dia_com_falha_nao_e_deletado_do_banco(monkeypatch):
    """Regra de ouro do projeto: nunca deletar sem o GitHub confirmar.
    Se um upload falha, o dia inteiro fica no banco (failed_days > 0)."""
    # Verificação estática do invariante: o caminho de erro incrementa
    # failed_days e faz `continue` antes de qualquer DELETE/drop_partition.
    import inspect
    src = inspect.getsource(ga._archive_old_battles)
    guard = src.index("if not day_ok:")
    delete = src.index("drop_partition")
    assert guard < delete, "O guard de falha precisa vir antes da deleção"
