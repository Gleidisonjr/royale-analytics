import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent.parent.parent))

import asyncio
from fastapi import APIRouter, HTTPException
import math

from collection.api_client import RoyaleClient, NotFoundError, RoyaleAPIError
from app.cache import cache

router = APIRouter(prefix="/api/player", tags=["player"])


def _safe(val):
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _normalize_battle(raw: dict, player_tag: str) -> dict | None:
    mode = raw.get("gameMode", {}).get("name", "")
    team = raw.get("team", [{}])[0]
    opp  = raw.get("opponent", [{}])[0]

    t_crowns = team.get("crowns", 0)
    o_crowns = opp.get("crowns", 0)
    won = t_crowns > o_crowns

    ref = cache.cards_ref
    def enrich(cards):
        return [
            {
                "id":       str(c["id"]),
                "name":     c.get("name", ""),
                "elixir":   ref.get(str(c["id"]), {}).get("elixirCost", c.get("elixirCost", 0)),
                "rarity":   ref.get(str(c["id"]), {}).get("rarity", ""),
                "icon_url": ref.get(str(c["id"]), {}).get("iconUrl", ""),
            }
            for c in cards
        ]

    return {
        "battle_time":   raw.get("battleTime", ""),
        "game_mode":     mode,
        "arena":         raw.get("arena", {}).get("name", ""),
        "result":        "win" if won else "loss",
        "crowns":        t_crowns,
        "opponent_crowns": o_crowns,
        "starting_trophies": team.get("startingTrophies", 0),
        "trophy_change": team.get("trophyChange", 0),
        "my_deck":       enrich(team.get("cards", [])),
        "opp_deck":      enrich(opp.get("cards", [])),
        "my_elixir_avg": round(
            sum(ref.get(str(c["id"]), {}).get("elixirCost", 0) for c in team.get("cards", [])) / 8, 2
        ) if team.get("cards") else 0,
    }


@router.get("/{tag}")
async def get_player(tag: str):
    """Perfil completo de um jogador com histórico de batalhas."""
    async with RoyaleClient() as client:
        try:
            profile  = await client.get_player(tag)
            battles_raw = await client.get_battle_log(tag)
        except NotFoundError:
            raise HTTPException(status_code=404, detail=f"Jogador #{tag} não encontrado")
        except RoyaleAPIError as e:
            raise HTTPException(status_code=502, detail=str(e))

    battles = [
        b for raw in battles_raw
        if (b := _normalize_battle(raw, profile["tag"])) is not None
    ]

    ladder = [b for b in battles if b["game_mode"] in ("Ladder", "Ranked")]
    wins   = sum(1 for b in ladder if b["result"] == "win")

    # win rate por carta do jogador (cruzando com stats globais)
    card_ids_used: dict[str, int] = {}
    for b in ladder:
        for c in b["my_deck"]:
            card_ids_used[c["id"]] = card_ids_used.get(c["id"], 0) + 1

    global_wr = cache.card_stats.set_index("card_id")["win_rate"].to_dict()

    top_cards = sorted(
        [
            {
                "id":        cid,
                "name":      cache.cards_ref.get(cid, {}).get("name", cid),
                "uses":      uses,
                "global_wr": _safe(global_wr.get(cid)),
                "icon_url":  cache.cards_ref.get(cid, {}).get("iconUrl", ""),
            }
            for cid, uses in card_ids_used.items()
        ],
        key=lambda x: x["uses"],
        reverse=True,
    )[:8]

    clan = profile.get("clan", {})
    return {
        "tag":          profile["tag"],
        "name":         profile["name"],
        "level":        profile["expLevel"],
        "trophies":     profile["trophies"],
        "best_trophies": profile["bestTrophies"],
        "wins":         profile["wins"],
        "losses":       profile["losses"],
        "win_rate":     round(profile["wins"] / max(profile["wins"] + profile["losses"], 1), 4),
        "battle_count": profile["battleCount"],
        "three_crown_wins": profile.get("threeCrownWins", 0),
        "clan": {
            "name":    clan.get("name", ""),
            "tag":     clan.get("tag", ""),
            "badge_id": clan.get("badgeId", 0),
        } if clan else None,
        "recent_battles": battles[:25],
        "ladder_summary": {
            "total": len(ladder),
            "wins":  wins,
            "losses": len(ladder) - wins,
            "win_rate": round(wins / max(len(ladder), 1), 4),
        },
        "top_cards_used": top_cards,
    }
