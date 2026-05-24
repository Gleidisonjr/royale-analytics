from fastapi import APIRouter, Query, HTTPException
import math
import pandas as pd

from app.cache import cache

router = APIRouter(prefix="/api/matchup", tags=["matchup"])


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
    if not cache.matchup_ready:
        return {"ready": False, "cards": [], "matrix": [], "encounters": []}

    stats = cache.matchup_stats[cache.matchup_stats["encounters"] >= min_encounters].copy()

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


@router.get("/counters/{card_id}")
def get_card_counters(card_id: str, n: int = Query(8, ge=1, le=20)):
    """Melhores counters e piores matchups para uma carta específica."""
    if not cache.matchup_ready:
        raise HTTPException(status_code=503, detail="Matchup stats ainda sendo computados")

    stats = cache.matchup_stats
    ref   = cache.cards_ref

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
