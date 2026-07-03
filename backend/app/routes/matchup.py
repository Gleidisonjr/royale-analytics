import math

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from app.cache import cache

router = APIRouter(prefix="/api/matchup", tags=["matchup"])


def _lookup_from_cache(my_cards: list[str], opp_cards: list[str], df: pd.DataFrame) -> list[dict]:
    """Fast pairwise lookup from pre-computed matchup_stats DataFrame."""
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
                pairs.append({"my_card": my_card, "opp_card": opp_card, "win_rate": round(1 - rev[0], 4), "encounters": rev[1]})
            else:
                pairs.append({"my_card": my_card, "opp_card": opp_card, "win_rate": None, "encounters": 0})
    return pairs


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


@router.get("/status")
def get_status():
    return {"ready": cache.matchup_ready}


@router.get("/matrix")
def get_matchup_matrix(
    top_n: int = Query(15, ge=5, le=25),
    min_encounters: int = Query(100, ge=10),
):
    """Matriz NxN de win rates entre as cartas mais jogadas."""
    snap = cache.snapshot  # leitura consistente: ready + stats do mesmo snapshot
    if not snap.matchup_ready or snap.matchup_stats is None:
        return {"ready": False, "cards": [], "matrix": [], "encounters": []}

    stats = snap.matchup_stats[snap.matchup_stats["encounters"] >= min_encounters].copy()

    top_cards = (
        pd.concat([stats["winner_card"], stats["loser_card"]])
        .value_counts()
        .head(top_n)
        .index.tolist()
    )

    filtered = stats[
        stats["winner_card"].isin(top_cards) & stats["loser_card"].isin(top_cards)
    ]

    ref = cache.cards_ref
    cards_info = [
        {
            "id":       cid,
            "name":     ref.get(cid, {}).get("name", cid),
            "icon_url": ref.get(cid, {}).get("iconUrl", ""),
            "elixir":   ref.get(cid, {}).get("elixirCost", 0),
        }
        for cid in top_cards
    ]

    n = len(top_cards)
    matrix     = [[None] * n for _ in range(n)]
    encounters = [[0]    * n for _ in range(n)]
    idx = {cid: i for i, cid in enumerate(top_cards)}

    for _, row in filtered.iterrows():
        i = idx.get(row["winner_card"])
        j = idx.get(row["loser_card"])
        if i is not None and j is not None:
            matrix[i][j]     = _safe(row["win_rate"])
            encounters[i][j] = int(row["encounters"])

    return {
        "ready":      True,
        "cards":      cards_info,
        "matrix":     matrix,
        "encounters": encounters,
    }


@router.get("/cards")
def get_all_cards():
    """Lista todas as cartas disponíveis para o deck builder."""
    ref = cache.cards_ref
    cards = [
        {
            "id":           cid,
            "name":         info.get("name", cid),
            "icon_url":     info.get("iconUrl", ""),
            "elixir":       info.get("elixirCost", 0),
            "rarity":       info.get("rarity", "common"),
            "max_level":    info.get("maxLevel", 14),
            "is_evolution": info.get("isEvolution", False),
            "is_heroic":    info.get("isHeroic", False),
            "base_id":      info.get("baseId"),
        }
        for cid, info in ref.items()
        if info.get("name")
    ]
    # Base cards first, then evo variants, then hero variants
    base   = [c for c in cards if not c["is_evolution"] and not c["is_heroic"]]
    evos   = [c for c in cards if c["is_evolution"]]
    heroes = [c for c in cards if c["is_heroic"]]
    base.sort(key=lambda c: (c["elixir"], c["name"]))
    evos.sort(key=lambda c: (c["elixir"], c["name"]))
    heroes.sort(key=lambda c: (c["elixir"], c["name"]))
    cards = base + evos + heroes
    return {"cards": cards}


@router.get("/compare")
def compare_decks(
    my_cards:     str = Query(..., description="IDs de carta separados por vírgula (até 8)"),
    opp_cards:    str = Query(..., description="IDs de carta separados por vírgula (até 8)"),
    trophy_range: str | None = Query(None),
    arena_id:     int | None = Query(None),
):
    """Win rates pairwise para meu deck vs deck do adversário."""
    my  = [c.strip() for c in my_cards.split(",")  if c.strip()][:8]
    opp = [c.strip() for c in opp_cards.split(",") if c.strip()][:8]

    if not my or not opp:
        raise HTTPException(status_code=400, detail="my_cards e opp_cards são obrigatórios")

    snap = cache.snapshot  # leitura consistente: ready + stats do mesmo snapshot
    if not trophy_range and arena_id is None and snap.matchup_ready and snap.matchup_stats is not None:
        pairs = _lookup_from_cache(my, opp, snap.matchup_stats)
    else:
        from analytics.sql_analytics import card_pair_matchup_sql
        df    = card_pair_matchup_sql(my, opp, trophy_range=trophy_range, arena_id=arena_id)
        pairs = [
            {
                "my_card":    str(row["my_card"]),
                "opp_card":   str(row["opp_card"]),
                "win_rate":   _safe(row["win_rate"]),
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
    expected_wr = round(sum(wrs) / len(wrs), 4) if wrs else None
    total_enc   = sum(p["encounters"] for p in pairs)

    return {
        "pairs":            pairs,
        "expected_wr":      expected_wr,
        "total_encounters": total_enc,
        "filter":           {"trophy_range": trophy_range, "arena_id": arena_id},
    }


@router.get("/counters/{card_id}")
def get_card_counters(card_id: str, n: int = Query(8, ge=1, le=20)):
    """Melhores counters e piores matchups para uma carta específica."""
    snap = cache.snapshot  # leitura consistente: ready + stats do mesmo snapshot
    if not snap.matchup_ready or snap.matchup_stats is None:
        raise HTTPException(status_code=503, detail="Matchup stats ainda sendo computados")

    stats = snap.matchup_stats
    ref   = snap.cards_ref

    def enrich(df: pd.DataFrame, opp_col: str) -> list[dict]:
        return [
            {
                "id":         str(row[opp_col]),
                "name":       ref.get(str(row[opp_col]), {}).get("name", row[opp_col]),
                "icon_url":   ref.get(str(row[opp_col]), {}).get("iconUrl", ""),
                "win_rate":   _safe(row["win_rate"]),
                "encounters": int(row["encounters"]),
            }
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

    return {
        "card_id":   card_id,
        "card_name": ref.get(card_id, {}).get("name", card_id),
        "beaten_by": enrich(beaten_by, "winner_card"),
        "beats":     enrich(beats, "loser_card"),
    }
