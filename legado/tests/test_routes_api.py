"""
Testes das rotas principais da API com cache fake (Fase 1.6).
Publica um CacheSnapshot sintético direto no cache (troca atômica do 1.1)
e exercita os endpoints via TestClient — sem banco, sem lifespan, sem rede.
"""

import sys
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

from app.cache import CacheSnapshot, cache  # noqa: E402
from app.main import app  # noqa: E402

CARDS_REF = {
    "26000000": {"name": "Knight",  "elixirCost": 3, "rarity": "common", "iconUrl": "http://x/knight.png"},
    "26000001": {"name": "Archers", "elixirCost": 3, "rarity": "common", "iconUrl": "http://x/archers.png"},
    "28000000": {"name": "Fireball", "elixirCost": 4, "rarity": "rare",  "iconUrl": "http://x/fireball.png"},
}

DECK_IDS = ["26000000", "26000001", "28000000", "26000000", "26000001", "28000000", "26000000", "26000001"]


def _fake_snapshot() -> CacheSnapshot:
    return CacheSnapshot(
        cards_ref=CARDS_REF,
        card_stats=pd.DataFrame({
            "card_id":        ["26000000", "26000001", "28000000"],
            "card_name":      ["Knight", "Archers", "Fireball"],
            "win_rate":       [0.55, 0.48, float("nan")],  # NaN precisa virar null
            "usage_rate":     [0.30, 0.22, 0.10],
            "games_played":   [5000, 3000, 150],
            "wilson_ci_low":  [0.54, 0.47, 0.05],
            "wilson_ci_high": [0.56, 0.49, 0.30],
            "_coluna_interna": [1, 2, 3],  # não está no schema — não pode vazar na resposta
        }),
        meta_scatter=pd.DataFrame({
            "card_id":      ["26000000", "26000001"],
            "card_name":    ["Knight", "Archers"],
            "win_rate":     [0.55, 0.48],
            "usage_rate":   [0.30, 0.22],
            "games_played": [5000, 3000],
        }),
        top_decks=pd.DataFrame({
            "deck_key":   [",".join(DECK_IDS)],
            "deck_names": ["Knight, Archers, Fireball..."],
            "games":      [420],
            "wins":       [260],
            "win_rate":   [0.619],
        }),
        synergies=pd.DataFrame({
            "card_a":   ["26000000"],
            "card_b":   ["28000000"],
            "games":    [800],
            "win_rate": [0.58],
            "lift":     [1.12],
        }),
        crown_dist=pd.DataFrame({"crowns": [1, 2, 3], "count": [100, 80, 40]}),
        elixir_eff=pd.DataFrame({
            "elixir_bin": ["3.0-3.5", "3.5-4.0"],
            "games":      [900, 1200],
            "win_rate":   [0.52, 0.49],
        }),
        summary={
            "total_battles": 12345,
            "period_start": "2026-06-01",
            "period_end": "2026-06-30",
            "total_cards": len(CARDS_REF),
            "total_arenas": 2,
            "avg_elixir_winner": 3.4,
            "avg_elixir_loser": 3.6,
            "levels_available": False,
            "trophy_ranges": {"6000-7000": 12345},
        },
        matchup_stats=pd.DataFrame({
            "winner_card": ["26000000", "28000000"],
            "loser_card":  ["28000000", "26000001"],
            "win_rate":    [0.61, 0.54],
            "encounters":  [500, 300],
        }),
        matchup_ready=True,
        loaded=True,
    )


@pytest.fixture()
def client():
    """TestClient com snapshot fake publicado; restaura o snapshot original ao fim."""
    original = cache.snapshot
    cache._publish(_fake_snapshot())
    try:
        # Sem `with` — lifespan (cache.load real, scheduler) não roda
        yield TestClient(app, raise_server_exceptions=False)
    finally:
        cache._publish(original)


@pytest.fixture()
def client_vazio():
    """TestClient com cache vazio (estado pré-primeira-coleta)."""
    original = cache.snapshot
    cache._publish(CacheSnapshot())
    try:
        yield TestClient(app, raise_server_exceptions=False)
    finally:
        cache._publish(original)


# ── Raiz e summary ────────────────────────────────────────────────────────────

def test_root_reflete_o_snapshot(client):
    r = client.get("/")
    assert r.status_code == 200
    body = r.json()
    assert body["battles_loaded"] == 12345
    assert body["matchup_ready"] is True


def test_meta_summary(client):
    r = client.get("/api/meta/summary")
    assert r.status_code == 200
    assert r.json()["total_battles"] == 12345


# ── /api/meta/cards ───────────────────────────────────────────────────────────

def test_meta_cards_enriquece_e_ordena(client):
    r = client.get("/api/meta/cards", params={"min_games": 1, "sort_by": "games_played"})
    assert r.status_code == 200
    cards = r.json()
    assert len(cards) == 3
    assert cards[0]["card_id"] == "26000000"        # mais jogado primeiro
    assert cards[0]["rarity"] == "common"           # enriquecido do cards_ref
    assert cards[0]["icon_url"].endswith("knight.png")


def test_meta_cards_nan_vira_null(client):
    r = client.get("/api/meta/cards", params={"min_games": 1})
    fireball = next(c for c in r.json() if c["card_id"] == "28000000")
    assert fireball["win_rate"] is None  # NaN não pode vazar como JSON inválido


def test_meta_cards_filtra_min_games(client):
    r = client.get("/api/meta/cards", params={"min_games": 1000})
    ids = {c["card_id"] for c in r.json()}
    assert ids == {"26000000", "26000001"}  # Fireball (150 games) filtrado


def test_meta_cards_valida_query_params(client):
    assert client.get("/api/meta/cards", params={"limit": 99999}).status_code == 422
    assert client.get("/api/meta/cards", params={"sort_by": "hack"}).status_code == 422


def test_meta_cards_contrato_do_schema(client):
    """O response_model (1.2) deixa passar campos do contrato e barra colunas internas."""
    r = client.get("/api/meta/cards", params={"min_games": 1})
    knight = next(c for c in r.json() if c["card_id"] == "26000000")
    assert knight["wilson_ci_low"] == pytest.approx(0.54)   # campo do contrato passa
    assert "_coluna_interna" not in knight                   # coluna interna não vaza


# ── /api/decks ────────────────────────────────────────────────────────────────

def test_decks_top_monta_deck_completo(client):
    r = client.get("/api/decks/top", params={"min_games": 1})
    assert r.status_code == 200
    deck = r.json()[0]
    assert len(deck["deck_cards"]) == 8
    assert deck["deck_cards"][0]["name"] == "Knight"
    assert deck["games"] == 420
    # 6 cartas de 3 elixir + 2 de 4 → (6*3 + 2*4)/8 = 3.25
    assert deck["avg_elixir"] == pytest.approx(3.25, abs=0.01)


def test_decks_synergies(client):
    r = client.get("/api/decks/synergies", params={"min_games": 1})
    pair = r.json()[0]
    assert pair["card_a_name"] == "Knight"
    assert pair["card_b_name"] == "Fireball"
    assert pair["card_a_icon"].endswith("knight.png")
    assert pair["lift"] == 1.12


# ── /api/matchup ──────────────────────────────────────────────────────────────

def test_matchup_status_e_matrix(client):
    assert client.get("/api/matchup/status").json() == {"ready": True}

    r = client.get("/api/matchup/matrix", params={"min_encounters": 100})
    assert r.status_code == 200
    body = r.json()
    assert body["ready"] is True
    assert len(body["cards"]) == len(body["matrix"])


def test_matchup_matrix_com_cache_vazio_nao_quebra(client_vazio):
    r = client_vazio.get("/api/matchup/matrix")
    assert r.status_code == 200
    assert r.json()["ready"] is False


def test_matchup_cards_ordena_por_elixir_e_nome(client):
    r = client.get("/api/matchup/cards")
    assert r.status_code == 200
    cards = r.json()["cards"]
    assert [c["name"] for c in cards] == ["Archers", "Knight", "Fireball"]  # (elixir, nome)
    assert cards[0]["rarity"] == "common"
    assert cards[0]["max_level"] == 14          # default quando o ref não traz maxLevel
    assert cards[0]["is_evolution"] is False


def test_matchup_compare_usa_cache_e_inverte_par(client):
    r = client.get("/api/matchup/compare", params={
        "my_cards": "26000000,26000001",
        "opp_cards": "28000000",
    })
    assert r.status_code == 200
    body = r.json()
    by_pair = {(p["my_card"], p["opp_card"]): p for p in body["pairs"]}
    assert by_pair[("26000000", "28000000")]["win_rate"] == 0.61          # par direto
    assert by_pair[("26000001", "28000000")]["win_rate"] == pytest.approx(0.46)  # 1 - 0.54 (par invertido)
    assert body["expected_wr"] == pytest.approx(0.535)
    assert body["total_encounters"] == 800


def test_matchup_compare_sem_cartas_da_400(client):
    r = client.get("/api/matchup/compare", params={"my_cards": " ", "opp_cards": "28000000"})
    assert r.status_code == 400


def test_matchup_counters(client):
    r = client.get("/api/matchup/counters/26000000")
    assert r.status_code == 200
    body = r.json()
    assert body["card_name"] == "Knight"
    assert body["beats"][0]["id"] == "28000000"
    assert body["beats"][0]["name"] == "Fireball"
    assert body["beaten_by"] == []              # ninguém vence o Knight no dataset fake
    assert "elixir" not in body["beats"][0]     # contrato: counters não expõem elixir/rarity


def test_matchup_counters_sem_stats_da_503(client_vazio):
    assert client_vazio.get("/api/matchup/counters/26000000").status_code == 503


# ── /api/live (sem banco no ambiente de teste) ────────────────────────────────

def test_live_stats_sem_banco_mantem_payload_enxuto(client):
    """Sem dados, o payload histórico tem só 2 chaves — exclude_unset preserva isso."""
    r = client.get("/api/live/stats")
    assert r.status_code == 200
    assert r.json() == {"total_snapshots": 0, "hours_window": 48}


# ── Cache vazio (pré-primeira-coleta) — nada pode dar 500 ─────────────────────

@pytest.mark.parametrize("path", [
    "/",
    "/api/meta/summary",
    "/api/meta/cards",
    "/api/meta/scatter",
    "/api/meta/cards/by-arena",
    "/api/meta/cards/by-trophy",
    "/api/meta/arenas",
    "/api/meta/crowns",
    "/api/meta/elixir",
    "/api/meta/levels/status",
    "/api/meta/levels/cards",
    "/api/meta/levels/deck",
    "/api/meta/levels/collection",
    "/api/decks/top",
    "/api/decks/synergies",
    "/api/matchup/status",
    "/api/matchup/cards",
    "/api/live/stats",
    "/api/live/top-decks",
    "/api/live/top-cards",
])
def test_endpoints_com_cache_vazio_respondem_200(client_vazio, path):
    r = client_vazio.get(path)
    assert r.status_code == 200, f"{path} → {r.status_code}: {r.text[:120]}"
