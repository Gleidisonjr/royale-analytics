"""
Busca batalhas via API com níveis de carta e grava amostra enriquecida.
Usado quando battles.ndjson legado não contém winner_card_levels.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "collection"))

from collection.api_client import NotFoundError, RoyaleClient
from collection.crawler import normalize_battle

VISITED = ROOT / "data" / "raw" / "visited_tags.txt"
DEFAULT_OUT = ROOT / "data" / "sample" / "battles_sample.ndjson"


async def fetch_sample(target: int, out: Path, max_tags: int) -> int:
    tags: list[str] = []
    if VISITED.exists():
        tags = [t.strip() for t in VISITED.read_text(encoding="utf-8").splitlines() if t.strip()]
    if not tags:
        raise SystemExit("Nenhuma tag em visited_tags.txt — rode o crawler primeiro.")

    seen: set[str] = set()
    written = 0
    out.parent.mkdir(parents=True, exist_ok=True)

    with out.open("w", encoding="utf-8") as fout:
        async with RoyaleClient() as client:
            for tag in tags[:max_tags]:
                if written >= target:
                    break
                try:
                    battles = await client.get_battle_log(tag)
                except NotFoundError:
                    continue
                for raw in battles:
                    norm = normalize_battle(raw)
                    if not norm or "winner_card_levels" not in norm:
                        continue
                    key = (
                        norm["battle_time"],
                        norm["winner_tag"],
                        norm["loser_tag"],
                    )
                    if key in seen:
                        continue
                    seen.add(key)
                    fout.write(json.dumps(norm, ensure_ascii=False) + "\n")
                    written += 1
                    if written >= target:
                        break
                if written % 500 == 0 and written:
                    print(f"  {written:,} batalhas...")

    print(f"Concluido: {written:,} batalhas -> {out}")
    return written


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("-n", type=int, default=10_000)
    p.add_argument("--out", type=Path, default=DEFAULT_OUT)
    p.add_argument("--max-tags", type=int, default=800)
    args = p.parse_args()
    asyncio.run(fetch_sample(args.n, args.out, args.max_tags))
