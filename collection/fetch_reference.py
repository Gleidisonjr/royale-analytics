"""
Busca e persiste os dados de referência da API:
  - cards.json  : id -> {name, elixirCost, rarity, type} + entradas _evo
  - arenas.json : id -> name  (derivado das batalhas)
"""

import asyncio
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from api_client import RoyaleClient

REF_DIR = Path(__file__).parent.parent / "data" / "reference"

# Slugs de cartas com evolução confirmada (cr-api-assets, prefixo -ev1.png)
_EVO_SLUGS = {
    "archers","baby-dragon","barbarians","bats","battle-ram","bomber",
    "cannon","dart-goblin","electro-dragon","executioner","firecracker",
    "furnace","giant-snowball","goblin-barrel","goblin-cage","goblin-drill",
    "goblin-giant","hunter","ice-spirit","inferno-dragon","knight",
    "lumberjack","mega-knight","mortar","musketeer","pekka",
    "royal-ghost","royal-giant","royal-hogs","royal-recruits",
    "skeleton-army","skeleton-barrel","skeletons","tesla","valkyrie",
    "wall-breakers","witch","wizard","zap",
}

_HEROIC_SLUGS = {
    "mighty-miner", "skeleton-king", "archer-queen",
    "golden-knight", "monk", "little-prince", "goblinstein", "boss-bandit",
}

_CDN = "https://raw.githubusercontent.com/RoyaleAPI/cr-api-assets/master/cards"


def _name_to_slug(name: str) -> str:
    s = name.lower()
    s = re.sub(r"[^a-z0-9\s]", "", s)
    s = s.strip()
    s = re.sub(r"\s+", "-", s)
    return s


def _add_evo_entries(cards: dict) -> dict:
    slug_map = {_name_to_slug(v["name"]): k for k, v in cards.items() if v.get("name")}
    evo_entries = {}
    for ev_slug in _EVO_SLUGS:
        base_id = slug_map.get(ev_slug)
        if not base_id:
            continue
        base = cards[base_id]
        evo_entries[f"{base_id}_evo"] = {
            "name":        f"{base['name']} (Evo)",
            "elixirCost":  base["elixirCost"],
            "rarity":      base["rarity"],
            "maxLevel":    base["maxLevel"],
            "iconUrl":     f"{_CDN}/{ev_slug}-ev1.png",
            "isEvolution": True,
            "baseId":      base_id,
        }
    return {**cards, **evo_entries}


def _add_heroic_entries(cards: dict) -> dict:
    slug_map = {_name_to_slug(v["name"]): k for k, v in cards.items() if v.get("name") and not v.get("isEvolution")}
    heroic_entries = {}
    for slug in _HEROIC_SLUGS:
        base_id = slug_map.get(slug)
        if not base_id:
            continue
        base = cards[base_id]
        # Prefer heroicIconUrl captured from API; fall back to CDN pattern
        icon = base.get("heroicIconUrl") or f"{_CDN}/{slug}-hero.png"
        heroic_entries[f"{base_id}_hero"] = {
            "name":       f"{base['name']} (Hero)",
            "elixirCost": base["elixirCost"],
            "rarity":     base["rarity"],
            "maxLevel":   base["maxLevel"],
            "iconUrl":    icon,
            "isHeroic":   True,
            "baseId":     base_id,
        }
    return {**cards, **heroic_entries}


async def fetch_cards():
    async with RoyaleClient() as client:
        raw = await client.get_all_cards()

    cards = {
        str(c["id"]): {
            "name":          c["name"],
            "elixirCost":    c.get("elixirCost", 0),
            "rarity":        c.get("rarity", ""),
            "maxLevel":      c.get("maxLevel", 14),
            "iconUrl":       c.get("iconUrls", {}).get("medium", ""),
            "heroicIconUrl": c.get("iconUrls", {}).get("heroic", ""),
        }
        for c in raw
    }

    cards = _add_evo_entries(cards)
    cards = _add_heroic_entries(cards)

    out = REF_DIR / "cards.json"
    out.write_text(json.dumps(cards, indent=2, ensure_ascii=False), encoding="utf-8")
    base_count   = sum(1 for v in cards.values() if not v.get("isEvolution") and not v.get("isHeroic"))
    evo_count    = sum(1 for v in cards.values() if v.get("isEvolution"))
    heroic_count = sum(1 for v in cards.values() if v.get("isHeroic"))
    print(f"cards.json salvo — {base_count} base + {evo_count} evo + {heroic_count} hero = {len(cards)} total")
    return cards


async def main():
    REF_DIR.mkdir(parents=True, exist_ok=True)
    await fetch_cards()


asyncio.run(main())
