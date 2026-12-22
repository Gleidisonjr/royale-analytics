"""Lógica compartilhada de perfil de jogador (live API)."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))


from app.cache import CacheSnapshot, cache
from app.utils import json_safe
from collection.api_client import RoyaleClient

# Nota: os enrichers daqui misturam dados vindos da API live (name, level, count,
# iconUrls) com o cards_ref — por isso não usam o card_info de services/cards.


def _normalize_battle(raw: dict, ref: dict) -> dict | None:
    mode = raw.get("gameMode", {}).get("name", "")
    team = raw.get("team", [{}])[0]
    opp = raw.get("opponent", [{}])[0]

    t_crowns = team.get("crowns", 0)
    o_crowns = opp.get("crowns", 0)
    won = t_crowns > o_crowns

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


def _enrich_card(c: dict, ref: dict) -> dict:
    cid = str(c.get("id", ""))
    icon = (
        c.get("iconUrls", {}).get("medium", "")
        or ref.get(cid, {}).get("iconUrl", "")
    )
    return {
        "id": cid,
        "name": c.get("name") or ref.get(cid, {}).get("name", cid),
        "elixir": ref.get(cid, {}).get("elixirCost", c.get("elixirCost", 0)),
        "rarity": ref.get(cid, {}).get("rarity", c.get("rarity", "")),
        "icon_url": icon,
        "level": c.get("level", 0),
        "max_level": c.get("maxLevel", 14),
        "star_level": c.get("starLevel", 0),
        "count": c.get("count", 0),
    }


def _build_profile_payload(profile: dict, battles_raw: list, snap: CacheSnapshot) -> dict:
    """Monta o payload do perfil usando UM snapshot — card_stats e cards_ref consistentes."""
    ref = snap.cards_ref
    battles = [b for raw in battles_raw if (b := _normalize_battle(raw, ref)) is not None]
    ladder = [b for b in battles if b["game_mode"] in ("Ladder", "Ranked")]
    wins = sum(1 for b in ladder if b["result"] == "win")

    card_ids_used: dict[str, int] = {}
    for b in ladder:
        for c in b["my_deck"]:
            card_ids_used[c["id"]] = card_ids_used.get(c["id"], 0) + 1

    global_wr = snap.card_stats.set_index("card_id")["win_rate"].to_dict()

    top_cards = sorted(
        [
            {
                "id": cid,
                "name": ref.get(cid, {}).get("name", cid),
                "uses": uses,
                "global_wr": json_safe(global_wr.get(cid)),
                "icon_url": ref.get(cid, {}).get("iconUrl", ""),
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

    # Card collection — sorted by level desc then rarity
    rarity_order = {"Champion": 0, "Legendary": 1, "Ultimate Champion": 2,
                    "Gold Royale": 3, "Epic": 4, "Rare": 5, "Common": 6, "": 7}
    card_collection = sorted(
        [_enrich_card(c, ref) for c in cards],
        key=lambda c: (-(c["level"]), rarity_order.get(c["rarity"], 99)),
    )

    # Current deck
    current_deck = [_enrich_card(c, ref) for c in profile.get("currentDeck", [])]

    # Favourite card
    fav = profile.get("currentFavouriteCard", {}) or {}
    favourite_card = _enrich_card(fav, ref) if fav.get("id") else None

    # Badges — keep only those with icons
    badges = [
        {
            "name": b.get("name", ""),
            "level": b.get("level"),
            "max_level": b.get("maxLevel"),
            "progress": b.get("progress"),
            "target": b.get("target"),
            "icon_url": b.get("iconUrls", {}).get("large", ""),
        }
        for b in profile.get("badges", [])
        if b.get("iconUrls", {}).get("large")
    ]

    # Arena
    arena = profile.get("arena", {}) or {}

    # League stats
    league_raw = profile.get("leagueStatistics", {}) or {}
    def _season(s: dict | None) -> dict | None:
        if not s:
            return None
        return {
            "trophies": s.get("trophies"),
            "best_trophies": s.get("bestTrophies"),
            "rank": s.get("rank"),
        }

    # Profile icon
    profile_icon = (profile.get("profileIcon", {}) or {}).get("iconUrls", {}).get("medium", "")

    return {
        "tag": profile["tag"],
        "name": profile["name"],
        "level": profile["expLevel"],
        "exp_points": profile.get("expPoints", 0),
        "star_points": profile.get("starPoints", 0),
        "profile_icon_url": profile_icon,
        "trophies": profile["trophies"],
        "best_trophies": profile["bestTrophies"],
        "legendary_trophies": profile.get("legendaryTrophies", 0),
        "arena": {"id": arena.get("id", 0), "name": arena.get("name", "")},
        "wins": profile["wins"],
        "losses": profile["losses"],
        "win_rate": round(profile["wins"] / max(profile["wins"] + profile["losses"], 1), 4),
        "battle_count": profile["battleCount"],
        "three_crown_wins": profile.get("threeCrownWins", 0),
        "three_crown_rate": round(profile.get("threeCrownWins", 0) / max(profile["wins"], 1), 4),
        "challenge_cards_won": profile.get("challengeCardsWon", 0),
        "challenge_max_wins": profile.get("challengeMaxWins", 0),
        "tournament_cards_won": profile.get("tournamentCardsWon", 0),
        "tournament_battle_count": profile.get("tournamentBattleCount", 0),
        "donations": profile.get("donations", 0),
        "donations_received": profile.get("donationsReceived", 0),
        "total_donations": profile.get("totalDonations", 0),
        "avg_card_level": avg_card_level,
        "cards_maxed": maxed,
        "cards_owned": len(cards),
        "clan": {
            "name": clan.get("name", ""),
            "tag": clan.get("tag", ""),
            "badge_id": clan.get("badgeId", 0),
            "role": profile.get("role", ""),
        } if clan else None,
        "current_deck": current_deck,
        "favourite_card": favourite_card,
        "card_collection": card_collection,
        "badges": badges,
        "league_stats": {
            "current_season":  _season(league_raw.get("currentSeason")),
            "previous_season": _season(league_raw.get("previousSeason")),
            "best_season":     _season(league_raw.get("bestSeason")),
        } if league_raw else None,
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
    return _build_profile_payload(profile, battles_raw, cache.snapshot)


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
