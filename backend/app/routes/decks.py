import math

from fastapi import APIRouter, Query

from app.cache import cache

router = APIRouter(prefix="/api/decks", tags=["decks"])


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


@router.get("/top")
def get_top_decks(
    min_games: int = Query(5, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    """Top decks por número de partidas com win rate."""
    df = cache.top_decks.copy()
    if df.empty:
        return []
    df = df[df["games"] >= min_games].head(limit)

    ref = cache.cards_ref
    results = []
    for _, row in df.iterrows():
        deck_names = row["deck_names"]
        deck_ids   = row["deck_key"].split(",")
        results.append({
            "deck_key":  row["deck_key"],
            "deck_names": deck_names,
            "deck_cards": [
                {
                    "id":       cid,
                    "name":     ref.get(cid, {}).get("name", cid),
                    "elixir":   ref.get(cid, {}).get("elixirCost", 0),
                    "rarity":   ref.get(cid, {}).get("rarity", ""),
                    "icon_url": ref.get(cid, {}).get("iconUrl", ""),
                }
                for cid in deck_ids
            ],
            "games":    int(row["games"]),
            "wins":     int(row["wins"]),
            "win_rate": _safe(row["win_rate"]),
            "avg_elixir": round(
                sum(ref.get(cid, {}).get("elixirCost", 0) for cid in deck_ids) / 8, 2
            ),
        })
    return results


@router.get("/synergies")
def get_synergies(
    min_games: int = Query(100, ge=1),
    limit: int = Query(30, ge=1, le=200),
):
    """Pares de cartas com maior sinergia (win rate quando jogadas juntas)."""
    df = cache.synergies.copy()
    if df.empty:
        return []
    df = df[df["games"] >= min_games].head(limit)

    ref = cache.cards_ref
    results = []
    for _, row in df.iterrows():
        cid_a = str(row["card_a"])
        cid_b = str(row["card_b"])
        results.append({
            "card_a_id":   cid_a,
            "card_a_name": ref.get(cid_a, {}).get("name", cid_a),
            "card_a_icon": ref.get(cid_a, {}).get("iconUrl", ""),
            "card_b_id":   cid_b,
            "card_b_name": ref.get(cid_b, {}).get("name", cid_b),
            "card_b_icon": ref.get(cid_b, {}).get("iconUrl", ""),
            "games":    int(row["games"]),
            "win_rate": _safe(row["win_rate"]),
            "lift":     _safe(row["lift"]),
        })
    return results
