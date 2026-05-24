"""Lógica compartilhada de perfil de jogador (live API)."""

from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from typing import Any

from collection.api_client import RoyaleClient, NotFoundError, RoyaleAPIError
from app.cache import cache


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _normalize_battle(raw: dict) -> dict | None:
    mode = raw.get("gameMode", {}).get("name", "")
    team = raw.get("team", [{}])[0]
    opp = raw.get("opponent", [{}])[0]

    t_crowns = team.get("crowns", 0)
    o_crowns = opp.get("crowns", 0)
    won = t_crowns > o_crowns

    ref = cache.cards_ref

    def enrich(cards):
        return [
            {
                "id": str(c["id"]),
                "name": c.get("name", ""),
                "elixir": ref.get(str(c["id"]), {}).get("elixirCost", c.get("elixirCost", 0)),
                "rarity": ref.get(str(c["id"]), {}).get("rarity", ""),
                "icon_url": ref.get(str(c["id"]), {}).get("iconUrl", ""),
                "level": c.get("level", 0),
            }
            for c in cards
        ]

    return {
        "battle_time": raw.get("battleTime", ""),
        "game_mode": mode,
        "arena": raw.get("arena", {}).get("name", ""),
        "result": "win" if won else "loss",
        "crowns": t_crowns,
        "opponent_crowns": o_crowns,
        "starting_trophies": team.get("startingTrophies", 0),
        "trophy_change": team.get("trophyChange", 0),
        "my_deck": enrich(team.get("cards", [])),
        "opp_deck": enrich(opp.get("cards", [])),
        "my_elixir_avg": round(
            sum(ref.get(str(c["id"]), {}).get("elixirCost", 0) for c in team.get("cards", [])) / 8,
            2,
        ) if team.get("cards") else 0,
    }


def _build_profile_payload(profile: dict, battles_raw: list) -> dict:
    battles = [b for raw in battles_raw if (b := _normalize_battle(raw)) is not None]
    ladder = [b for b in battles if b["game_mode"] in ("Ladder", "Ranked")]
    wins = sum(1 for b in ladder if b["result"] == "win")

    card_ids_used: dict[str, int] = {}
    for b in ladder:
        for c in b["my_deck"]:
            card_ids_used[c["id"]] = card_ids_used.get(c["id"], 0) + 1

    global_wr = cache.card_stats.set_index("card_id")["win_rate"].to_dict()

    top_cards = sorted(
        [
            {
                "id": cid,
                "name": cache.cards_ref.get(cid, {}).get("name", cid),
                "uses": uses,
                "global_wr": _safe(global_wr.get(cid)),
                "icon_url": cache.cards_ref.get(cid, {}).get("iconUrl", ""),
            }
            for cid, uses in card_ids_used.items()
        ],
        key=lambda x: x["uses"],
        reverse=True,
    )[:8]

    clan = profile.get("clan", {}) or {}
    cards = profile.get("cards", [])
    avg_card_level = round(sum(c.get("level", 0) for c in cards) / max(len(cards), 1), 2) if cards else 0
    maxed = sum(1 for c in cards if c.get("level") == c.get("maxLevel"))

    return {
        "tag": profile["tag"],
        "name": profile["name"],
        "level": profile["expLevel"],
        "trophies": profile["trophies"],
        "best_trophies": profile["bestTrophies"],
        "wins": profile["wins"],
        "losses": profile["losses"],
        "win_rate": round(profile["wins"] / max(profile["wins"] + profile["losses"], 1), 4),
        "battle_count": profile["battleCount"],
        "three_crown_wins": profile.get("threeCrownWins", 0),
        "three_crown_rate": round(
            profile.get("threeCrownWins", 0) / max(profile["wins"], 1),
            4,
        ),
        "avg_card_level": avg_card_level,
        "cards_maxed": maxed,
        "clan": {
            "name": clan.get("name", ""),
            "tag": clan.get("tag", ""),
            "badge_id": clan.get("badgeId", 0),
        } if clan else None,
        "recent_battles": battles[:25],
        "ladder_summary": {
            "total": len(ladder),
            "wins": wins,
            "losses": len(ladder) - wins,
            "win_rate": round(wins / max(len(ladder), 1), 4),
        },
        "top_cards_used": top_cards,
    }


async def fetch_player_profile(tag: str) -> dict:
    async with RoyaleClient() as client:
        profile = await client.get_player(tag)
        battles_raw = await client.get_battle_log(tag)
    return _build_profile_payload(profile, battles_raw)


def _norm(tag: str) -> str:
    return tag.lstrip("#").upper()


def _radar_metrics(p: dict) -> dict[str, float]:
    """Normaliza métricas 0–1 para radar chart."""
    ladder_wr = p["ladder_summary"]["win_rate"] if p["ladder_summary"]["total"] else p["win_rate"]
    avg_elixir = 0.0
    if p["recent_battles"]:
        avg_elixir = sum(b["my_elixir_avg"] for b in p["recent_battles"][:10]) / min(len(p["recent_battles"]), 10)

    return {
        "win_rate": round(p["win_rate"], 4),
        "ladder_wr": round(ladder_wr, 4),
        "trophies": round(min(p["trophies"] / 15_000, 1.0), 4),
        "card_level": round(min(p.get("avg_card_level", 0) / 15, 1.0), 4),
        "elixir_eff": round(max(0, 1 - (avg_elixir - 3.0) / 4.0), 4),
        "three_crown": round(min(p.get("three_crown_rate", 0) * 2, 1.0), 4),
    }


async def compare_players(tag_a: str, tag_b: str) -> dict:
    a = await fetch_player_profile(_norm(tag_a))
    b = await fetch_player_profile(_norm(tag_b))
    return {
        "player_a": a,
        "player_b": b,
        "radar_a": _radar_metrics(a),
        "radar_b": _radar_metrics(b),
        "dimensions": [
            {"key": "win_rate", "label": "Win Rate Geral"},
            {"key": "ladder_wr", "label": "WR Ladder Recente"},
            {"key": "trophies", "label": "Troféus"},
            {"key": "card_level", "label": "Nível Médio Cartas"},
            {"key": "elixir_eff", "label": "Eficiência Elixir"},
            {"key": "three_crown", "label": "Taxa 3 Coroas"},
        ],
    }
