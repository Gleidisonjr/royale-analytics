"""
Path of Legends (PoL) — endpoints for the ranked mode leaderboard and stats.
Data source: `players` table (pol_last_league, pol_best_league, season_trophies…)
             `current_decks` table (live deck snapshots with pol_league)
"""
import math
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from app.cache import cache
from db.database import engine, is_db_available

router = APIRouter(prefix="/api/pol", tags=["pol"])

# Sistema de ranked pós junho 2025: Master I→III, Campeão, Grande Campeão, Campeão Real, Campeão Supremo
# Valores legados (pré junho 2025) 10–14 mantidos para compatibilidade com dados históricos
POL_LEAGUE_NAMES = {
    0:  "Não classificado",
    # Sistema atual (leagueNumber 1–7)
    1:  "Master I",         2:  "Master II",        3:  "Master III",
    4:  "Campeão",          5:  "Grande Campeão",
    6:  "Campeão Real",     7:  "Campeão Supremo",
    # Legado (leagueNumber 10–14, dados coletados antes do rework)
    10: "Master I",         11: "Master II",        12: "Master III",
    13: "Campeão",          14: "Grande Campeão",
}

POL_LEAGUE_TIER = {
    0:  "Não classificado",
    1:  "Master",  2:  "Master",  3:  "Master",
    4:  "Campeão", 5:  "Grande Campeão",
    6:  "Campeão Real", 7: "Campeão Supremo",
    10: "Master",  11: "Master",  12: "Master",
    13: "Campeão", 14: "Grande Campeão",
}

# Mapeamento tier → lista de league numbers (novo + legado)
POL_TIER_LEAGUES: dict[str, list[int]] = {
    "Master":            [1, 2, 3, 10, 11, 12],
    "Campeão":           [4, 13],
    "Grande Campeão":    [5, 14],
    "Campeão Real":      [6],
    "Campeão Supremo":   [7],
}


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _enrich_deck(card_ids: list, card_names: list, ref: dict) -> list:
    result = []
    for i, cid in enumerate(card_ids):
        cid_str = str(cid)
        name = card_names[i] if i < len(card_names) else cid_str
        info = ref.get(cid_str, {})
        result.append({
            "id":       cid_str,
            "name":     info.get("name", name),
            "icon_url": info.get("iconUrl", ""),
            "elixir":   info.get("elixir", 0),
            "rarity":   info.get("rarity", ""),
        })
    return result


# ─── /pol/summary ─────────────────────────────────────────────────────────────

@router.get("/summary")
def get_pol_summary():
    """Aggregate stats per PoL league from the players table."""
    if not is_db_available():
        return {"available": False, "leagues": []}

    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT
                pol_last_league,
                COUNT(*)                       AS total_players,
                ROUND(AVG(trophies))           AS avg_trophies,
                ROUND(AVG(season_trophies))    AS avg_season_trophies,
                ROUND(AVG(season_best))        AS avg_season_best,
                MAX(season_best)               AS max_season_best,
                ROUND(AVG(wins::float / NULLIF(battle_count, 0) * 100), 1) AS avg_win_rate
            FROM players
            WHERE pol_last_league > 0
            GROUP BY pol_last_league
            ORDER BY pol_last_league DESC
        """)).mappings().fetchall()

    total_ranked = sum(r["total_players"] for r in rows)

    leagues = []
    for r in rows:
        lg = r["pol_last_league"]
        leagues.append({
            "league":            lg,
            "league_name":       POL_LEAGUE_NAMES.get(lg, f"Liga {lg}"),
            "tier":              POL_LEAGUE_TIER.get(lg, ""),
            "total_players":     r["total_players"],
            "pct":               round(r["total_players"] / total_ranked * 100, 1) if total_ranked else 0,
            "avg_trophies":      _safe(r["avg_trophies"]),
            "avg_season_trophies": _safe(r["avg_season_trophies"]),
            "avg_season_best":   _safe(r["avg_season_best"]),
            "max_season_best":   _safe(r["max_season_best"]),
            "avg_win_rate":      _safe(r["avg_win_rate"]),
        })

    return {
        "available":     True,
        "total_ranked":  total_ranked,
        "leagues":       leagues,
    }


# ─── /pol/leaderboard ─────────────────────────────────────────────────────────

@router.get("/leaderboard")
def get_pol_leaderboard(
    tier:    Optional[str] = Query(None, description="Filtrar por tier: Master, Campeão, Grande Campeão, Campeão Real, Campeão Supremo"),
    limit:   int = Query(50,  ge=1,  le=200),
    offset:  int = Query(0,   ge=0),
):
    """Ranked player leaderboard sorted by (pol_last_league DESC, season_best DESC)."""
    if not is_db_available():
        return {"available": False, "players": [], "total": 0}

    params: dict = {"limit": limit, "offset": offset}
    league_filter = ""
    if tier and tier in POL_TIER_LEAGUES:
        leagues = POL_TIER_LEAGUES[tier]
        placeholders = ", ".join(f":lg{i}" for i in range(len(leagues)))
        league_filter = f"AND pol_last_league IN ({placeholders})"
        for i, lg in enumerate(leagues):
            params[f"lg{i}"] = lg

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            SELECT
                tag, name, trophies, exp_level,
                wins, losses, battle_count,
                arena_name, clan_tag, clan_name,
                best_trophies, three_crown_wins,
                pol_last_league, pol_best_league, pol_best_trophies,
                season_trophies, season_best,
                cards_total, cards_maxed,
                favourite_card_id, favourite_card_name,
                current_deck_ids, current_deck_names, current_deck_elixir
            FROM players
            WHERE pol_last_league > 0
              {league_filter}
            ORDER BY pol_last_league DESC, season_best DESC, trophies DESC
            LIMIT :limit OFFSET :offset
        """), params).mappings().fetchall()

        count_row = conn.execute(text(f"""
            SELECT COUNT(*) AS n FROM players
            WHERE pol_last_league > 0 {league_filter}
        """), {k: v for k, v in params.items() if k not in ("limit", "offset")}).mappings().fetchone()

    ref = cache.cards_ref
    players_out = []
    for i, r in enumerate(rows):
        deck_ids   = list(r["current_deck_ids"]   or [])
        deck_names = list(r["current_deck_names"] or [])
        deck_cards = _enrich_deck(deck_ids, deck_names, ref)

        lg = r["pol_last_league"] or 0
        win_rate = (r["wins"] / r["battle_count"] * 100) if r["battle_count"] else 0

        players_out.append({
            "rank":              offset + i + 1,
            "tag":               r["tag"],
            "name":              r["name"],
            "trophies":          r["trophies"],
            "exp_level":         r["exp_level"],
            "wins":              r["wins"],
            "losses":            r["losses"],
            "battle_count":      r["battle_count"],
            "win_rate":          round(win_rate, 1),
            "arena_name":        r["arena_name"],
            "clan_tag":          r["clan_tag"],
            "clan_name":         r["clan_name"],
            "best_trophies":     r["best_trophies"],
            "three_crown_wins":  r["three_crown_wins"],
            "pol_last_league":   lg,
            "pol_last_league_name": POL_LEAGUE_NAMES.get(lg, ""),
            "pol_tier":          POL_LEAGUE_TIER.get(lg, ""),
            "pol_best_league":   r["pol_best_league"],
            "pol_best_league_name": POL_LEAGUE_NAMES.get(r["pol_best_league"] or 0, ""),
            "pol_best_trophies": r["pol_best_trophies"],
            "season_trophies":   r["season_trophies"],
            "season_best":       r["season_best"],
            "cards_total":       r["cards_total"],
            "cards_maxed":       r["cards_maxed"],
            "favourite_card_id":   r["favourite_card_id"],
            "favourite_card_name": r["favourite_card_name"],
            "favourite_card_icon": ref.get(str(r["favourite_card_id"] or ""), {}).get("iconUrl", ""),
            "deck_cards":        deck_cards,
            "deck_elixir":       _safe(r["current_deck_elixir"]),
        })

    return {
        "available": True,
        "total":     count_row["n"] if count_row else 0,
        "players":   players_out,
    }


# ─── /pol/top-cards ───────────────────────────────────────────────────────────

@router.get("/top-cards")
def get_pol_top_cards(
    tier:  Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=50),
):
    """Most-used cards in the ranked mode (from current_decks snapshots)."""
    if not is_db_available():
        return {"available": False, "cards": []}

    params: dict = {}
    league_filter = ""
    if tier and tier in POL_TIER_LEAGUES:
        leagues = POL_TIER_LEAGUES[tier]
        placeholders = ", ".join(f":lg{i}" for i in range(len(leagues)))
        league_filter = f"WHERE pol_league IN ({placeholders})"
        for i, lg in enumerate(leagues):
            params[f"lg{i}"] = lg

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            WITH exploded AS (
                SELECT
                    json_array_elements_text(deck_ids)   AS card_id,
                    json_array_elements_text(deck_names) AS card_name
                FROM current_decks
                {league_filter}
            )
            SELECT card_id, card_name, COUNT(*) AS usage_count
            FROM exploded
            GROUP BY card_id, card_name
            ORDER BY usage_count DESC
            LIMIT :limit
        """), {**params, "limit": limit}).mappings().fetchall()

    total = sum(r["usage_count"] for r in rows) or 1
    ref = cache.cards_ref

    cards = []
    for r in rows:
        cid = str(r["card_id"])
        info = ref.get(cid, {})
        cards.append({
            "card_id":     cid,
            "card_name":   info.get("name", r["card_name"]),
            "icon_url":    info.get("iconUrl", ""),
            "elixir":      info.get("elixir", 0),
            "rarity":      info.get("rarity", ""),
            "usage_count": r["usage_count"],
            "usage_pct":   round(r["usage_count"] / total * 100, 2),
        })

    return {"available": True, "cards": cards}


# ─── /pol/top-decks ───────────────────────────────────────────────────────────

@router.get("/top-decks")
def get_pol_top_decks(
    tier:  Optional[str] = Query(None),
    limit: int = Query(15, ge=1, le=50),
):
    """Most-used deck combinations in the ranked mode (from current_decks snapshots)."""
    if not is_db_available():
        return {"available": False, "decks": []}

    params: dict = {}
    league_filter = "WHERE 1=1"
    if tier and tier in POL_TIER_LEAGUES:
        leagues = POL_TIER_LEAGUES[tier]
        placeholders = ", ".join(f":lg{i}" for i in range(len(leagues)))
        league_filter = f"WHERE pol_league IN ({placeholders})"
        for i, lg in enumerate(leagues):
            params[f"lg{i}"] = lg

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            SELECT
                deck_ids::text                    AS deck_key,
                deck_names                        AS deck_names,
                deck_ids                          AS deck_ids,
                COUNT(*)                          AS usage_count,
                AVG(trophies)                     AS avg_trophies,
                AVG(deck_elixir)                  AS avg_elixir
            FROM current_decks
            {league_filter}
            GROUP BY deck_ids::text, deck_names, deck_ids
            ORDER BY usage_count DESC
            LIMIT :limit
        """), {**params, "limit": limit}).mappings().fetchall()

    total = sum(r["usage_count"] for r in rows) or 1
    ref = cache.cards_ref

    decks = []
    for r in rows:
        ids   = list(r["deck_ids"]   or [])
        names = list(r["deck_names"] or [])
        deck_cards = _enrich_deck(ids, names, ref)

        decks.append({
            "deck_key":    r["deck_key"],
            "deck_ids":    ids,
            "deck_names":  names,
            "deck_cards":  deck_cards,
            "usage_count": r["usage_count"],
            "usage_pct":   round(r["usage_count"] / total * 100, 2),
            "avg_trophies": round(_safe(r["avg_trophies"]) or 0),
            "avg_elixir":   round(_safe(r["avg_elixir"]) or 0, 2),
        })

    return {"available": True, "decks": decks}
