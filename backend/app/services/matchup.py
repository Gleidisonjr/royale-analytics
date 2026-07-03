"""
Lógica dos endpoints /api/matchup — funções puras sobre um CacheSnapshot (Fase 1.2).
As decisões de status HTTP (400/503) ficam na rota; aqui só transformação de dados.
"""

from __future__ import annotations

import pandas as pd

from app.cache import CacheSnapshot
from app.schemas.matchup import (
    AllCardsOut,
    BuilderCardOut,
    CompareFilterOut,
    CompareOut,
    CounterCardOut,
    CountersOut,
    MatchupStatusOut,
    MatrixCardOut,
    MatrixOut,
    PairOut,
)
from app.services.cards import card_info
from app.utils import json_safe


def get_status(snap: CacheSnapshot) -> MatchupStatusOut:
    return MatchupStatusOut(ready=snap.matchup_ready)


def get_matrix(snap: CacheSnapshot, top_n: int, min_encounters: int) -> MatrixOut:
    """Matriz NxN de win rates entre as cartas mais jogadas."""
    if not snap.matchup_ready or snap.matchup_stats is None:
        return MatrixOut(ready=False, cards=[], matrix=[], encounters=[])

    stats = snap.matchup_stats[snap.matchup_stats["encounters"] >= min_encounters]

    top_cards = (
        pd.concat([stats["winner_card"], stats["loser_card"]])
        .value_counts()
        .head(top_n)
        .index.tolist()
    )

    filtered = stats[
        stats["winner_card"].isin(top_cards) & stats["loser_card"].isin(top_cards)
    ]

    n = len(top_cards)
    matrix: list[list[float | None]] = [[None] * n for _ in range(n)]
    encounters = [[0] * n for _ in range(n)]
    idx = {cid: i for i, cid in enumerate(top_cards)}

    for _, row in filtered.iterrows():
        i = idx.get(row["winner_card"])
        j = idx.get(row["loser_card"])
        if i is not None and j is not None:
            matrix[i][j] = json_safe(row["win_rate"])
            encounters[i][j] = int(row["encounters"])

    return MatrixOut(
        ready=True,
        # card_info devolve rarity também — o schema MatrixCardOut a descarta
        cards=[MatrixCardOut(**card_info(cid, snap.cards_ref)) for cid in top_cards],
        matrix=matrix,
        encounters=encounters,
    )


def list_all_cards(snap: CacheSnapshot) -> AllCardsOut:
    """Todas as cartas para o deck builder — base primeiro, depois evos, depois heros."""
    cards = [
        BuilderCardOut(
            id=cid,
            name=info.get("name", cid),
            icon_url=info.get("iconUrl", ""),
            elixir=info.get("elixirCost", 0),
            rarity=info.get("rarity", "common"),
            max_level=info.get("maxLevel", 14),
            is_evolution=info.get("isEvolution", False),
            is_heroic=info.get("isHeroic", False),
            base_id=info.get("baseId"),
        )
        for cid, info in snap.cards_ref.items()
        if info.get("name")
    ]
    base = sorted((c for c in cards if not c.is_evolution and not c.is_heroic), key=lambda c: (c.elixir, c.name))
    evos = sorted((c for c in cards if c.is_evolution), key=lambda c: (c.elixir, c.name))
    heroes = sorted((c for c in cards if c.is_heroic), key=lambda c: (c.elixir, c.name))
    return AllCardsOut(cards=base + evos + heroes)


def _lookup_from_cache(my_cards: list[str], opp_cards: list[str], df: pd.DataFrame) -> list[dict]:
    """Lookup pairwise rápido no matchup_stats pré-computado do snapshot."""
    lookup: dict[tuple[str, str], tuple[float, int]] = {}
    for _, row in df.iterrows():
        lookup[(str(row["winner_card"]), str(row["loser_card"]))] = (float(row["win_rate"]), int(row["encounters"]))

    pairs = []
    for my_card in my_cards:
        for opp_card in opp_cards:
            if my_card == opp_card:
                continue
            fwd = lookup.get((my_card, opp_card))
            rev = lookup.get((opp_card, my_card))
            if fwd:
                pairs.append({"my_card": my_card, "opp_card": opp_card, "win_rate": fwd[0], "encounters": fwd[1]})
            elif rev:
                # par invertido: win rate do meu lado é o complemento
                pairs.append({"my_card": my_card, "opp_card": opp_card, "win_rate": round(1 - rev[0], 4), "encounters": rev[1]})
            else:
                pairs.append({"my_card": my_card, "opp_card": opp_card, "win_rate": None, "encounters": 0})
    return pairs


def compare_decks(
    snap: CacheSnapshot,
    my: list[str],
    opp: list[str],
    trophy_range: str | None,
    arena_id: int | None,
) -> CompareOut:
    """Win rates pairwise entre dois decks — cache quando sem filtros, SQL com filtros."""
    if not trophy_range and arena_id is None and snap.matchup_ready and snap.matchup_stats is not None:
        pairs = _lookup_from_cache(my, opp, snap.matchup_stats)
    else:
        from analytics.sql_analytics import card_pair_matchup_sql

        df = card_pair_matchup_sql(my, opp, trophy_range=trophy_range, arena_id=arena_id)
        pairs = [
            {
                "my_card": str(row["my_card"]),
                "opp_card": str(row["opp_card"]),
                "win_rate": json_safe(row["win_rate"]),
                "encounters": int(row["encounters"]),
            }
            for _, row in df.iterrows()
        ]
        # preenche pares sem dados
        have = {(p["my_card"], p["opp_card"]) for p in pairs}
        for mc in my:
            for oc in opp:
                if mc != oc and (mc, oc) not in have:
                    pairs.append({"my_card": mc, "opp_card": oc, "win_rate": None, "encounters": 0})

    wrs = [p["win_rate"] for p in pairs if p["win_rate"] is not None]
    return CompareOut(
        pairs=[PairOut(**p) for p in pairs],
        expected_wr=round(sum(wrs) / len(wrs), 4) if wrs else None,
        total_encounters=sum(p["encounters"] for p in pairs),
        filter=CompareFilterOut(trophy_range=trophy_range, arena_id=arena_id),
    )


def get_counters(snap: CacheSnapshot, card_id: str, n: int) -> CountersOut:
    """Melhores counters e piores matchups de uma carta (pressupõe matchup_ready)."""
    stats = snap.matchup_stats
    ref = snap.cards_ref

    def enrich(df: pd.DataFrame, opp_col: str) -> list[CounterCardOut]:
        return [
            CounterCardOut(
                # card_info devolve elixir/rarity também — o schema os descarta
                **card_info(row[opp_col], ref),
                win_rate=json_safe(row["win_rate"]),
                encounters=int(row["encounters"]),
            )
            for _, row in df.iterrows()
        ]

    beaten_by = (
        stats[stats["loser_card"] == card_id]
        .sort_values("win_rate", ascending=False)
        .head(n)
    )
    beats = (
        stats[stats["winner_card"] == card_id]
        .sort_values("win_rate", ascending=False)
        .head(n)
    )

    return CountersOut(
        card_id=card_id,
        card_name=ref.get(card_id, {}).get("name", card_id),
        beaten_by=enrich(beaten_by, "winner_card"),
        beats=enrich(beats, "loser_card"),
    )
