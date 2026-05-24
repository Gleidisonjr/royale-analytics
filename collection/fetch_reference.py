"""
Busca e persiste os dados de referência da API:
  - cards.json  : id -> {name, elixirCost, rarity, type}
  - arenas.json : id -> name  (derivado das batalhas)
"""

import asyncio
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from api_client import RoyaleClient

REF_DIR = Path(__file__).parent.parent / "data" / "reference"


async def fetch_cards():
    async with RoyaleClient() as client:
        raw = await client.get_all_cards()

    cards = {
        str(c["id"]): {
            "name":        c["name"],
            "elixirCost":  c.get("elixirCost", 0),
            "rarity":      c.get("rarity", ""),
            "maxLevel":    c.get("maxLevel", 14),
            "iconUrl":     c.get("iconUrls", {}).get("medium", ""),
        }
        for c in raw
    }

    out = REF_DIR / "cards.json"
    out.write_text(json.dumps(cards, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"cards.json salvo — {len(cards)} cartas")
    return cards


async def main():
    REF_DIR.mkdir(parents=True, exist_ok=True)
    await fetch_cards()


asyncio.run(main())
