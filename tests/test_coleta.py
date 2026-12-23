"""Testes do robô de coleta, sem rede: só a parte que transforma a resposta da API."""
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "coleta"))
import crawler  # noqa: E402


def carta(i, nivel=10, elixir=3):
    return {"id": 26000000 + i, "name": f"Carta {i}", "level": nivel, "elixirCost": elixir}


def batalha(coroas_time, coroas_adv, modo="Ladder", trofeus_adv=9000):
    return {
        "battleTime": "20261222T181501.000Z",
        "gameMode": {"name": modo},
        "arena": {"id": 1, "name": "Arena"},
        "team": [{"tag": "#EU", "crowns": coroas_time, "startingTrophies": 9100, "trophyChange": 30, "cards": [carta(i) for i in range(8)]}],
        "opponent": [{"tag": "#ELE", "crowns": coroas_adv, "startingTrophies": trofeus_adv, "trophyChange": -30, "cards": [carta(i + 8, elixir=5) for i in range(8)]}],
    }


def test_vencedor_e_quem_tem_mais_coroas():
    b = crawler.normalize_battle(batalha(1, 3))
    assert (b["winner_tag"], b["loser_tag"]) == ("#ELE", "#EU")
    assert b["winner_elixir_avg"] == 5 and b["loser_elixir_avg"] == 3
    assert len(b["winner_deck"]) == len(b["winner_card_levels"]) == 8


def test_descarta_empate_modo_fora_da_lista_e_deck_incompleto():
    assert crawler.normalize_battle(batalha(1, 1)) is None
    assert crawler.normalize_battle(batalha(2, 0, modo="Desafio 2v2")) is None
    incompleta = batalha(2, 0)
    incompleta["opponent"][0]["cards"] = incompleta["opponent"][0]["cards"][:5]
    assert crawler.normalize_battle(incompleta) is None


def test_adversario_entra_na_fronteira_conforme_o_modo():
    # na escada, só adversários acima do piso de troféus; no ranqueado a pontuação é outra e todos entram
    assert crawler.process_raw_battles("#EU", [batalha(2, 0, trofeus_adv=3000)])[1] == []
    assert crawler.process_raw_battles("#EU", [batalha(2, 0, trofeus_adv=9000)])[1] == ["#ELE"]
    assert crawler.process_raw_battles("#EU", [batalha(2, 0, modo="Ranked1v1_NewArena", trofeus_adv=0)])[1] == ["#ELE"]


def test_chave_e_caminho_da_rodada():
    b = crawler.normalize_battle(batalha(2, 0))
    assert crawler.chave(b) == "#EU|#ELE|20261222T181501.000Z"
    quando = datetime(2026, 12, 22, 18, 15, 1, tzinfo=timezone.utc)
    assert crawler.caminho_da_rodada(quando, 592) == "data/battles/2026/12/22/coleta_20261222T181501_r00592.ndjson.gz"
