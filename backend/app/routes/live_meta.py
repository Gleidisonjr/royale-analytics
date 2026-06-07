"""
Live Meta — endpoints sobre o meta em tempo real a partir da tabela current_decks.
Dados coletados diretamente do banco, sem cache em memória.
"""
from __future__ import annotations

import math
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Query
from sqlalchemy import text

from db.database import engine, is_db_available

router = APIRouter(prefix="/api/live", tags=["live-meta"])

POL_LEAGUE_NAMES = {
    0: "Não classificado",
    1: "Bronze I", 2: "Bronze II", 3: "Bronze III",
    4: "Prata I",  5: "Prata II",  6: "Prata III",
    7: "Ouro I",   8: "Ouro II",   9: "Ouro III",
    10: "Mestre I", 11: "Mestre II", 12: "Mestre III",
    13: "Campeão",  14: "Grande Campeão",
}


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _query_decks(hours: int = 48, min_trophies: int = 0, pol_league: Optional[int] = None):
    if not is_db_available():
        return []
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    filters = ["collected_at >= :since"]
    params: dict = {"since": since}
    if min_trophies:
        filters.append("trophies >= :min_trophies")
        params["min_trophies"] = min_trophies
    if pol_league is not None:
        filters.append("pol_league = :pol_league")
        params["pol_league"] = pol_league
    where = " AND ".join(filters)
    sql = f"SELECT player_tag, trophies, deck_ids, deck_names, deck_elixir, pol_league FROM current_decks WHERE {where}"
    with engine.connect() as conn:
        rows = conn.execute(text(sql), params).fetchall()
    return rows


@router.get("/stats")
def get_live_stats(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
):
    """Resumo dos snapshots de decks coletados."""
    rows = _query_decks(hours=hours, min_trophies=min_trophies)
    if not rows:
        return {"total_snapshots": 0, "hours_window": hours}

    trophies = [r.trophies or 0 for r in rows]
    leagues = [r.pol_league or 0 for r in rows]
    elixirs = [r.deck_elixir or 0 for r in rows]

    league_dist = {}
    for lg, count in sorted(Counter(leagues).items()):
        league_dist[POL_LEAGUE_NAMES.get(lg, f"Liga {lg}")] = count

    return {
        "total_snapshots": len(rows),
        "hours_window": hours,
        "avg_trophies": round(sum(trophies) / len(trophies), 0),
        "max_trophies": max(trophies),
        "avg_elixir": round(sum(elixirs) / len(elixirs), 2),
        "pol_league_distribution": league_dist,
    }


@router.get("/top-decks")
def get_top_decks(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
    pol_league: Optional[int] = Query(None, ge=0, le=14),
    limit: int = Query(20, ge=1, le=100),
):
    """Decks mais usados no meta atual, agrupados por composição."""
    from app.cache import cache
    rows = _query_decks(hours=hours, min_trophies=min_trophies, pol_league=pol_league)
    if not rows:
        return []

    # Agrupa por composição normalizada (deck_ids ordenados)
    deck_groups: dict[str, dict] = {}
    for r in rows:
        ids = r.deck_ids or []
        key = "|".join(sorted(str(i) for i in ids))
        if key not in deck_groups:
            deck_groups[key] = {
                "deck_ids":   ids,
                "deck_names": r.deck_names or [],
                "deck_elixir": r.deck_elixir,
                "trophies_sum": 0,
                "usage_count": 0,
                "pol_leagues": [],
            }
        g = deck_groups[key]
        g["usage_count"] += 1
        g["trophies_sum"] += r.trophies or 0
        g["pol_leagues"].append(r.pol_league or 0)

    ref = cache.cards_ref
    total = len(rows)
    results = []
    for g in sorted(deck_groups.values(), key=lambda x: x["usage_count"], reverse=True)[:limit]:
        avg_lg = sum(g["pol_leagues"]) / len(g["pol_leagues"])
        deck_cards = [
            {
                "id":       str(cid),
                "name":     g["deck_names"][i] if i < len(g["deck_names"]) else "",
                "icon_url": ref.get(str(cid), {}).get("iconUrl", ""),
                "elixir":   ref.get(str(cid), {}).get("elixirCost", 0),
                "rarity":   ref.get(str(cid), {}).get("rarity", ""),
            }
            for i, cid in enumerate(g["deck_ids"])
        ]
        results.append({
            "deck_ids":    g["deck_ids"],
            "deck_names":  g["deck_names"],
            "deck_cards":  deck_cards,
            "deck_elixir": _safe(g["deck_elixir"]),
            "usage_count": g["usage_count"],
            "usage_pct":   round(g["usage_count"] / total * 100, 1),
            "avg_trophies": round(g["trophies_sum"] / g["usage_count"], 0),
            "avg_pol_league": round(avg_lg, 1),
            "avg_pol_league_name": POL_LEAGUE_NAMES.get(round(avg_lg), ""),
        })

    return results


@router.get("/top-cards")
def get_top_cards(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
    pol_league: Optional[int] = Query(None, ge=0, le=14),
    limit: int = Query(30, ge=1, le=121),
):
    """Cards mais usados no meta atual (frequência de aparição nos decks)."""
    from app.cache import cache

    rows = _query_decks(hours=hours, min_trophies=min_trophies, pol_league=pol_league)
    if not rows:
        return []

    total_decks = len(rows)
    card_count: Counter = Counter()
    card_names: dict[str, str] = {}

    for r in rows:
        ids   = r.deck_ids   or []
        names = r.deck_names or []
        for cid, cname in zip(ids, names):
            cid = str(cid)
            card_count[cid] += 1
            card_names[cid] = cname

    ref = cache.cards_ref
    results = []
    for cid, count in card_count.most_common(limit):
        info = ref.get(cid, {})
        results.append({
            "card_id":    cid,
            "card_name":  card_names.get(cid, info.get("name", "")),
            "usage_count": count,
            "usage_pct":   round(count / total_decks * 100, 1),
            "rarity":      info.get("rarity", ""),
            "elixir":      info.get("elixirCost", 0),
            "icon_url":    info.get("iconUrl", ""),
        })

    return results
