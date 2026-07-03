import math
from typing import Optional

from fastapi import APIRouter, Query

from app.cache import cache

router = APIRouter(prefix="/api/meta", tags=["meta"])


def _safe(val):
    """Converte NaN/inf para None (JSON-safe)."""
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _row_to_dict(row) -> dict:
    return {k: _safe(v) for k, v in row.items()}


@router.get("/summary")
def get_summary():
    """Resumo geral do dataset."""
    return cache.summary


@router.get("/cards")
def get_card_stats(
    min_games: int = Query(200, ge=1),
    sort_by: str = Query("win_rate", regex="^(win_rate|usage_rate|games_played)$"),
    limit: int = Query(30, ge=1, le=121),
):
    """Top cartas ordenadas por win_rate ou usage_rate."""
    df = cache.card_stats.copy()
    if df.empty:
        return []
    df = df[df["games_played"] >= min_games]

    # enriquece com dados de referência
    ref = cache.cards_ref
    df["rarity"]    = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))
    df["elixir"]    = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("elixirCost", 0))
    df["icon_url"]  = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("iconUrl", ""))

    df = df.sort_values(sort_by, ascending=False).head(limit)
    return [_row_to_dict(r) for _, r in df.iterrows()]


@router.get("/scatter")
def get_meta_scatter(min_games: int = Query(200, ge=1)):
    """Dados para o scatter plot Usage Rate × Win Rate."""
    df = cache.meta_scatter.copy()
    if df.empty:
        return []
    df = df[df["games_played"] >= min_games]

    ref = cache.cards_ref
    df["rarity"]   = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))
    df["elixir"]   = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("elixirCost", 0))
    df["icon_url"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("iconUrl", ""))

    return [_row_to_dict(r) for _, r in df.iterrows()]


@router.get("/cards/by-arena")
def get_cards_by_arena(
    arena_name: Optional[str] = Query(None),
    min_games: int = Query(50, ge=1),
    limit: int = Query(20, ge=1, le=121),
):
    """Win rate por carta filtrado por arena."""
    df = cache.card_stats_by_arena.copy()
    if df.empty:
        return []
    if arena_name:
        df = df[df["arena_name"] == arena_name]
    df = df[df["games_played"] >= min_games]

    ref = cache.cards_ref
    df["rarity"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))

    return [_row_to_dict(r) for _, r in df.head(limit).iterrows()]


@router.get("/cards/by-trophy")
def get_cards_by_trophy(
    trophy_range: Optional[str] = Query(None),
    min_games: int = Query(50, ge=1),
    limit: int = Query(20, ge=1, le=121),
):
    """Win rate por carta filtrado por faixa de trofeus."""
    df = cache.card_stats_by_trophy.copy()
    if df.empty:
        return []
    if trophy_range:
        df = df[df["trophy_range"].astype(str) == trophy_range]
    df = df[df["games_played"] >= min_games]

    ref = cache.cards_ref
    df["rarity"]   = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))
    df["icon_url"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("iconUrl", ""))
    df["elixir"]   = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("elixirCost", 0))

    return [_row_to_dict(r) for _, r in df.head(limit).iterrows()]


@router.get("/arenas")
def get_arenas():
    """Lista de arenas disponíveis no dataset."""
    from db.database import is_db_available
    if is_db_available():
        from analytics.sql_analytics import arenas_sql
        arenas = arenas_sql()
    elif not cache.df.empty:
        arenas = (
            cache.df.groupby(["arena_id", "arena_name"])
            .size()
            .reset_index(name="battle_count")
            .sort_values("battle_count", ascending=False)
        )
    else:
        return []
    return [_row_to_dict(r) for _, r in arenas.iterrows()]


@router.get("/crowns")
def get_crown_distribution():
    """Distribuição de coroas do vencedor."""
    df = cache.crown_dist.copy()
    if df.empty:
        return []
    return [_row_to_dict(r) for _, r in df.iterrows()]


@router.get("/elixir")
def get_elixir_efficiency():
    """Win rate por faixa de elixir médio do deck."""
    df = cache.elixir_eff.copy()
    if df.empty:
        return []
    df["elixir_bin"] = df["elixir_bin"].astype(str)
    df = df[df["games"] >= 500]
    return [_row_to_dict(r) for _, r in df.iterrows()]


@router.get("/levels/status")
def get_levels_status():
    return {
        "available": bool(cache.levels_available),
        "rows": int(len(cache.card_stats_by_level)),
    }


@router.get("/levels/cards")
def get_card_levels(
    card_id: Optional[str] = Query(None),
    min_games: int = Query(30, ge=1),
    limit: int = Query(200, ge=1, le=2000),
):
    """Win rate por carta segmentado por nível."""
    if not cache.levels_available:
        return {"available": False, "data": []}

    df = cache.card_stats_by_level.copy()
    df = df[df["games_played"] >= min_games]
    if card_id:
        df = df[df["card_id"] == card_id]

    ref = cache.cards_ref
    df["rarity"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))
    df["icon_url"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("iconUrl", ""))

    return {
        "available": True,
        "data": [_row_to_dict(r) for _, r in df.head(limit).iterrows()],
    }


@router.get("/levels/deck")
def get_deck_level_winrate():
    """Win rate por nível médio do deck vencedor."""
    if not cache.levels_available:
        return {"available": False, "data": []}
    df = cache.deck_level_wr.copy()
    return {
        "available": True,
        "data": [_row_to_dict(r) for _, r in df.iterrows()],
    }


@router.get("/levels/collection")
def get_card_collection_distribution(
    card_id: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=10000),
):
    if not cache.collection_dist_available:
        return {"available": False, "data": []}

    df = cache.card_collection_dist.copy()
    if card_id:
        df = df[df["card_id"] == card_id]

    ref = cache.cards_ref
    df["card_name"] = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("name", cid))
    df["icon_url"]  = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("iconUrl", ""))
    df["rarity"]    = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", ""))
    df["elixir"]    = df["card_id"].map(lambda cid: ref.get(str(cid), {}).get("elixirCost", 0))

    return {
        "available": True,
        "data": [_row_to_dict(r) for _, r in df.head(limit).iterrows()],
    }
