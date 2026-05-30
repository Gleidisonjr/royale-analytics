"""
Migra battles.ndjson (e opcionalmente players.ndjson) para o PostgreSQL.
Usa INSERT ... ON CONFLICT DO NOTHING para deduplicação segura.

Uso:
    python scripts/migrate_to_db.py
    python scripts/migrate_to_db.py --battles-only
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
load_dotenv(Path(__file__).parent.parent / ".env")

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy import func, select

from db.database import engine, create_tables
from db.models import Battle, Player

BATTLES_FILE = Path(__file__).parent.parent / "data" / "raw" / "battles.ndjson"
PLAYERS_FILE = Path(__file__).parent.parent / "data" / "raw" / "players.ndjson"
BATCH_SIZE   = 2_000


def _count_lines(path: Path) -> int:
    with path.open(encoding="utf-8") as f:
        return sum(1 for _ in f)


def _parse_dt(s: str) -> datetime:
    for fmt in ("%Y%m%dT%H%M%S.%fZ", "%Y%m%dT%H%M%SZ", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(s[:len(fmt.replace("%", "xx").replace("f", "xxxxxx"))], fmt)
        except ValueError:
            pass
    # fallback: tenta strptime com formato flexível
    s_clean = s[:19].replace("T", " ")
    return datetime.strptime(s_clean, "%Y%m%d %H%M%S") if "T" not in s_clean[:10] else datetime.fromisoformat(s_clean)


def _parse_battle_time(s: str) -> datetime:
    """Converte string estilo '20240101T120000.000Z' para datetime."""
    try:
        return datetime.strptime(s, "%Y%m%dT%H%M%S.%fZ")
    except ValueError:
        pass
    try:
        return datetime.strptime(s[:15], "%Y%m%dT%H%M%S")
    except ValueError:
        pass
    return datetime.fromisoformat(s.replace("Z", ""))


def migrate_battles() -> None:
    if not BATTLES_FILE.exists():
        print(f"[!] {BATTLES_FILE} não encontrado — pulando batalhas.")
        return

    total = _count_lines(BATTLES_FILE)
    print(f"Batalhas no NDJSON : {total:,}")

    with engine.connect() as conn:
        existing = conn.execute(select(func.count()).select_from(Battle)).scalar()
    print(f"Batalhas no banco  : {existing:,}")

    inserted = skipped = errors = 0
    batch: list[dict] = []

    def flush(batch: list[dict]) -> tuple[int, int]:
        if not batch:
            return 0, 0
        stmt = pg_insert(Battle.__table__).values(batch).on_conflict_do_nothing(
            index_elements=["battle_time", "winner_tag"]
        )
        with engine.begin() as conn:
            result = conn.execute(stmt)
        ins = result.rowcount
        return ins, len(batch) - ins

    with BATTLES_FILE.open(encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                r = json.loads(line)
            except json.JSONDecodeError:
                errors += 1
                continue

            try:
                bt = _parse_battle_time(r["battle_time"])
            except Exception:
                errors += 1
                continue

            batch.append({
                "battle_time":               bt,
                "arena_id":                  r.get("arena_id"),
                "arena_name":                r.get("arena_name", ""),
                "game_mode":                 r.get("game_mode", ""),
                "winner_tag":                r.get("winner_tag", ""),
                "winner_starting_trophies":  r.get("winner_starting_trophies"),
                "winner_trophy_change":      r.get("winner_trophy_change"),
                "winner_crowns":             r.get("winner_crowns"),
                "winner_deck":               r.get("winner_deck"),
                "winner_deck_names":         r.get("winner_deck_names"),
                "winner_elixir_avg":         r.get("winner_elixir_avg"),
                "winner_card_levels":        r.get("winner_card_levels"),
                "loser_tag":                 r.get("loser_tag", ""),
                "loser_starting_trophies":   r.get("loser_starting_trophies"),
                "loser_crowns":              r.get("loser_crowns"),
                "loser_deck":                r.get("loser_deck"),
                "loser_deck_names":          r.get("loser_deck_names"),
                "loser_elixir_avg":          r.get("loser_elixir_avg"),
                "loser_card_levels":         r.get("loser_card_levels"),
            })

            if len(batch) >= BATCH_SIZE:
                ins, skip = flush(batch)
                inserted += ins
                skipped  += skip
                batch = []
                pct = i / total * 100
                print(f"  {i:>7,}/{total:,} ({pct:.1f}%) — +{ins} inseridos, {skip} duplicados", end="\r")

    ins, skip = flush(batch)
    inserted += ins
    skipped  += skip

    print(f"\nBatalhas migradas  : {inserted:,} inseridas | {skipped:,} duplicadas | {errors} erros")


def migrate_players() -> None:
    if not PLAYERS_FILE.exists():
        print(f"[!] {PLAYERS_FILE} não encontrado — pulando jogadores.")
        return

    total = _count_lines(PLAYERS_FILE)
    print(f"\nJogadores no NDJSON: {total:,}")

    inserted = skipped = errors = 0
    batch: list[dict] = []

    def flush(batch):
        if not batch:
            return 0, 0
        stmt = pg_insert(Player.__table__).values(batch).on_conflict_do_nothing(
            index_elements=["tag", "collected_at"]
        )
        with engine.begin() as conn:
            result = conn.execute(stmt)
        ins = result.rowcount
        return ins, len(batch) - ins

    with PLAYERS_FILE.open(encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                r = json.loads(line)
            except json.JSONDecodeError:
                errors += 1
                continue

            try:
                ca = _parse_battle_time(r.get("collected_at", ""))
            except Exception:
                ca = datetime.utcnow()

            batch.append({
                "collected_at":       ca,
                "tag":                r.get("tag", ""),
                "name":               r.get("name", ""),
                "trophies":           r.get("trophies"),
                "exp_level":          r.get("exp_level"),
                "wins":               r.get("wins"),
                "losses":             r.get("losses"),
                "battle_count":       r.get("battle_count"),
                "arena_id":           r.get("arena_id"),
                "arena_name":         r.get("arena_name", ""),
                "clan_tag":           r.get("clan_tag", ""),
                "clan_name":          r.get("clan_name", ""),
                "current_deck_ids":   r.get("current_deck_ids"),
                "current_deck_names": r.get("current_deck_names"),
                "cards":              r.get("cards"),
            })

            if len(batch) >= BATCH_SIZE:
                ins, skip = flush(batch)
                inserted += ins
                skipped  += skip
                batch = []
                print(f"  {i:>6,}/{total:,} — +{ins} inseridos", end="\r")

    ins, skip = flush(batch)
    inserted += ins
    skipped  += skip

    print(f"\nJogadores migrados : {inserted:,} inseridos | {skipped:,} duplicados | {errors} erros")


def main() -> None:
    parser = argparse.ArgumentParser(description="Migra NDJSON → PostgreSQL")
    parser.add_argument("--battles-only", action="store_true")
    args = parser.parse_args()

    if engine is None:
        print("ERRO: DATABASE_URL não definido no .env")
        sys.exit(1)

    print("Criando tabelas se necessário...")
    create_tables()

    migrate_battles()
    if not args.battles_only:
        migrate_players()

    print("\nMigração concluída.")


if __name__ == "__main__":
    main()
