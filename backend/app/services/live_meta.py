"""
Lógica dos endpoints /api/live — meta em tempo real a partir da tabela current_decks.
Os dados vêm direto do banco (SQL parametrizado); o CacheSnapshot entra só para
enriquecer as cartas via cards_ref.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import text

from app.cache import CacheSnapshot
from app.schemas.live_meta import LiveCardOut, LiveDeckCardOut, LiveDeckOut, LiveStatsOut
from app.services.cards import card_info
from app.utils import json_safe
from db.database import engine, is_db_available

POL_LEAGUE_NAMES = {
    0: "Não classificado",
    1: "Bronze I", 2: "Bronze II", 3: "Bronze III",
    4: "Prata I",  5: "Prata II",  6: "Prata III",
    7: "Ouro I",   8: "Ouro II",   9: "Ouro III",
    10: "Mestre I", 11: "Mestre II", 12: "Mestre III",
    13: "Campeão",  14: "Grande Campeão",
}


def _query_decks(hours: int = 48, min_trophies: int = 0, pol_league: Optional[int] = None):
    """Snapshots de decks na janela — filtros whitelisted, valores sempre via binds."""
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


def get_live_stats(hours: int, min_trophies: int) -> LiveStatsOut:
    """Resumo dos snapshots de decks coletados."""
    rows = _query_decks(hours=hours, min_trophies=min_trophies)
    if not rows:
        # campos agregados ficam unset — exclude_unset mantém o payload enxuto
        return LiveStatsOut(total_snapshots=0, hours_window=hours)

    trophies = [r.trophies or 0 for r in rows]
    leagues = [r.pol_league or 0 for r in rows]
    elixirs = [r.deck_elixir or 0 for r in rows]

    league_dist = {}
    for lg, count in sorted(Counter(leagues).items()):
        league_dist[POL_LEAGUE_NAMES.get(lg, f"Liga {lg}")] = count

    return LiveStatsOut(
        total_snapshots=len(rows),
        hours_window=hours,
        avg_trophies=round(sum(trophies) / len(trophies), 0),
        max_trophies=max(trophies),
        avg_elixir=round(sum(elixirs) / len(elixirs), 2),
        pol_league_distribution=league_dist,
    )


def list_top_decks(
    snap: CacheSnapshot,
    hours: int,
    min_trophies: int,
    pol_league: Optional[int],
    limit: int,
) -> list[LiveDeckOut]:
    """Decks mais usados no meta atual, agrupados por composição normalizada."""
    rows = _query_decks(hours=hours, min_trophies=min_trophies, pol_league=pol_league)
    if not rows:
        return []

    deck_groups: dict[str, dict] = {}
    for r in rows:
        ids = r.deck_ids or []
        key = "|".join(sorted(str(i) for i in ids))
        if key not in deck_groups:
            deck_groups[key] = {
                "deck_ids": ids,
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

    ref = snap.cards_ref
    total = len(rows)
    results = []
    for g in sorted(deck_groups.values(), key=lambda x: x["usage_count"], reverse=True)[:limit]:
        avg_lg = sum(g["pol_leagues"]) / len(g["pol_leagues"])
        deck_cards = [
            # nome vem do snapshot armazenado (não do cards_ref) — resto via card_info
            LiveDeckCardOut(**{
                **card_info(cid, ref),
                "name": g["deck_names"][i] if i < len(g["deck_names"]) else "",
            })
            for i, cid in enumerate(g["deck_ids"])
        ]
        results.append(LiveDeckOut(
            deck_ids=g["deck_ids"],
            deck_names=g["deck_names"],
            deck_cards=deck_cards,
            deck_elixir=json_safe(g["deck_elixir"]),
            usage_count=g["usage_count"],
            usage_pct=round(g["usage_count"] / total * 100, 1),
            avg_trophies=round(g["trophies_sum"] / g["usage_count"], 0),
            avg_pol_league=round(avg_lg, 1),
            avg_pol_league_name=POL_LEAGUE_NAMES.get(round(avg_lg), ""),
        ))

    return results


def list_top_cards(
    snap: CacheSnapshot,
    hours: int,
    min_trophies: int,
    pol_league: Optional[int],
    limit: int,
) -> list[LiveCardOut]:
    """Cartas mais usadas no meta atual (frequência de aparição nos decks)."""
    rows = _query_decks(hours=hours, min_trophies=min_trophies, pol_league=pol_league)
    if not rows:
        return []

    total_decks = len(rows)
    card_count: Counter = Counter()
    card_names: dict[str, str] = {}

    for r in rows:
        ids = r.deck_ids or []
        names = r.deck_names or []
        for cid, cname in zip(ids, names):
            cid = str(cid)
            card_count[cid] += 1
            card_names[cid] = cname

    ref = snap.cards_ref
    results = []
    for cid, count in card_count.most_common(limit):
        info = ref.get(cid, {})
        results.append(LiveCardOut(
            card_id=cid,
            card_name=card_names.get(cid, info.get("name", "")),
            usage_count=count,
            usage_pct=round(count / total_decks * 100, 1),
            rarity=info.get("rarity", ""),
            elixir=info.get("elixirCost", 0),
            icon_url=info.get("iconUrl", ""),
        ))

    return results
