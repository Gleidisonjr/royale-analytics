"""
Testes do snapshot imutável do cache (Fase 1.1).
Cobrem: estado inicial vazio, imutabilidade, troca atômica,
publicação do matchup sem perder reload concorrente e
consistência de leitura sob reloads simultâneos.
"""

import dataclasses
import sys
import threading
from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

from app.cache import AppCache, CacheSnapshot  # noqa: E402


def _snapshot_com_dados(total_battles: int) -> CacheSnapshot:
    """Snapshot coerente: card_stats marcado com o mesmo total do summary."""
    return CacheSnapshot(
        cards_ref={"26000000": {"name": "Knight"}},
        card_stats=pd.DataFrame({"card_id": ["26000000"], "marker": [total_battles]}),
        summary={"total_battles": total_battles},
        loaded=True,
    )


# ── Estado inicial ─────────────────────────────────────────────────────────────

def test_cache_novo_comeca_vazio():
    c = AppCache()
    assert c.loaded is False
    assert c.matchup_ready is False
    assert c.matchup_stats is None
    assert c.card_stats.empty
    assert c.summary["total_battles"] == 0
    assert c.cards_ref == {}


def test_snapshots_vazios_nao_compartilham_summary():
    # default_factory: mutar o summary de um snapshot não pode vazar para outro
    a, b = CacheSnapshot(), CacheSnapshot()
    a.summary["total_battles"] = 99
    assert b.summary["total_battles"] == 0


# ── Imutabilidade ──────────────────────────────────────────────────────────────

def test_snapshot_e_congelado():
    snap = CacheSnapshot()
    with pytest.raises(dataclasses.FrozenInstanceError):
        snap.summary = {}


def test_atributos_do_cache_sao_somente_leitura():
    c = AppCache()
    with pytest.raises(AttributeError):
        c.card_stats = pd.DataFrame()


# ── Publicação atômica ─────────────────────────────────────────────────────────

def test_publish_troca_o_snapshot_inteiro():
    c = AppCache()
    snap = _snapshot_com_dados(1000)
    c._publish(snap)
    assert c.snapshot is snap
    assert c.loaded is True
    assert c.summary["total_battles"] == 1000
    assert c.cards_ref["26000000"]["name"] == "Knight"


def test_publish_matchup_anexa_ao_snapshot_vigente():
    c = AppCache()
    c._publish(_snapshot_com_dados(1000))

    matchup = pd.DataFrame({"winner_card": ["a"], "loser_card": ["b"],
                            "win_rate": [0.6], "encounters": [200]})
    c._publish_matchup(matchup)

    snap = c.snapshot
    assert snap.matchup_ready is True
    assert snap.matchup_stats is matchup
    # o resto do snapshot é preservado
    assert snap.summary["total_battles"] == 1000


def test_publish_matchup_nao_perde_reload_concorrente():
    """Se um reload publica snapshot novo antes do matchup terminar,
    o matchup deve anexar ao snapshot NOVO, não reverter para o antigo."""
    c = AppCache()
    c._publish(_snapshot_com_dados(1000))   # snapshot A (matchup começou aqui)
    c._publish(_snapshot_com_dados(2000))   # snapshot B (reload no meio)

    matchup = pd.DataFrame({"winner_card": ["a"], "loser_card": ["b"],
                            "win_rate": [0.6], "encounters": [200]})
    c._publish_matchup(matchup)

    snap = c.snapshot
    assert snap.summary["total_battles"] == 2000  # dados do reload preservados
    assert snap.matchup_ready is True


# ── Consistência sob concorrência ──────────────────────────────────────────────

def test_leitura_consistente_sob_reload_concorrente():
    """Reproduz a race original: um escritor alterna snapshots enquanto
    leitores checam que summary e card_stats vêm da mesma geração."""
    c = AppCache()
    c._publish(_snapshot_com_dados(1))

    stop = threading.Event()
    torn_reads: list[tuple[int, int]] = []

    def writer():
        gen = 2
        while not stop.is_set():
            c._publish(_snapshot_com_dados(gen))
            gen += 1

    def reader():
        for _ in range(20_000):
            snap = c.snapshot  # uma única leitura atômica
            total = snap.summary["total_battles"]
            marker = int(snap.card_stats["marker"].iloc[0])
            if total != marker:
                torn_reads.append((total, marker))

    w = threading.Thread(target=writer, daemon=True)
    readers = [threading.Thread(target=reader, daemon=True) for _ in range(4)]
    w.start()
    for r in readers:
        r.start()
    for r in readers:
        r.join(timeout=30)
    stop.set()
    w.join(timeout=5)

    assert torn_reads == [], f"Leituras inconsistentes detectadas: {torn_reads[:5]}"
