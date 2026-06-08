"""
Carrega batalhas em um DataFrame pandas limpo, tipado e enriquecido.
Tenta PostgreSQL primeiro (se DATABASE_URL configurado), senÃ£o NDJSON.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pandas as pd

_PROJECT_ROOT  = Path(__file__).parent.parent
RAW_BATTLES    = _PROJECT_ROOT / "data" / "raw" / "battles.ndjson"
SAMPLE_BATTLES = _PROJECT_ROOT / "data" / "sample" / "battles_sample.ndjson"
CARDS_REF      = _PROJECT_ROOT / "data" / "reference" / "cards.json"

TROPHY_BINS   = [0, 3000, 5000, 7000, 9000, 12000, 99_999]
TROPHY_LABELS = ["<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"]


def load_cards_ref() -> dict[str, dict]:
    if not CARDS_REF.exists():
        return {}
    return json.loads(CARDS_REF.read_text(encoding="utf-8"))


# â”€â”€ enriquecimento comum â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

def _enrich(df: pd.DataFrame) -> pd.DataFrame:
    """Adiciona colunas derivadas independente da origem dos dados."""
    if "battle_time" in df.columns and not pd.api.types.is_datetime64_any_dtype(df["battle_time"]):
        df["battle_time"] = pd.to_datetime(
            df["battle_time"], format="%Y%m%dT%H%M%S.%fZ", errors="coerce"
        )
    df["battle_time"] = df["battle_time"].dt.tz_localize(None)

    df["avg_trophies"] = (
        df["winner_starting_trophies"].fillna(0) +
        df["loser_starting_trophies"].fillna(0)
    ) / 2

    df["trophy_range"] = pd.cut(
        df["avg_trophies"],
        bins=TROPHY_BINS,
        labels=TROPHY_LABELS,
        right=False,
    )

    df["week"]        = df["battle_time"].dt.to_period("W")
    df["hour"]        = df["battle_time"].dt.hour
    df["day_of_week"] = df["battle_time"].dt.day_name()
    return df


# â”€â”€ carregamento do banco â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

MAX_BATTLES = int(os.getenv("MAX_BATTLES", "300000"))


def load_battles_from_db() -> pd.DataFrame:
    """Carrega as batalhas mais recentes do PostgreSQL (limitado por MAX_BATTLES)."""
    import sys
    sys.path.insert(0, str(_PROJECT_ROOT))

    from db.database import engine
    from sqlalchemy import text

    print(f"Carregando até {MAX_BATTLES:,} batalhas do PostgreSQL...")
    with engine.connect() as conn:
        df = pd.read_sql(
            text("""
                SELECT
                    battle_time, arena_id, arena_name, game_mode,
                    winner_tag, winner_starting_trophies, winner_trophy_change,
                    winner_crowns, winner_deck, winner_deck_names,
                    winner_elixir_avg, winner_card_levels,
                    loser_tag, loser_starting_trophies, loser_crowns,
                    loser_deck, loser_deck_names, loser_elixir_avg, loser_card_levels
                FROM battles
                ORDER BY battle_time DESC
                LIMIT :limit
            """),
            conn,
            params={"limit": MAX_BATTLES},
        )
    return _enrich(df)


# â”€â”€ carregamento do NDJSON â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

def resolve_battles_path() -> Path:
    override = os.getenv("ROYALE_BATTLES_PATH") or os.getenv("BATTLES_NDJSON")
    if override:
        return Path(override)
    if RAW_BATTLES.exists():
        return RAW_BATTLES
    if SAMPLE_BATTLES.exists():
        return SAMPLE_BATTLES
    return RAW_BATTLES


def load_battles_from_ndjson(path: Path | None = None) -> pd.DataFrame:
    src = path or resolve_battles_path()
    if not src.exists():
        raise FileNotFoundError(
            f"Dataset nÃ£o encontrado: {src}. "
            "Rode o crawler ou use data/sample/battles_sample.ndjson."
        )
    df = pd.read_json(src, lines=True)
    return _enrich(df)


# â”€â”€ entrada principal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

def load_battles(path: Path | None = None) -> pd.DataFrame:
    """
    Tenta PostgreSQL primeiro; fallback para NDJSON se DB indisponÃ­vel ou path explÃ­cito.
    """
    if path is None:
        try:
            import sys
            sys.path.insert(0, str(_PROJECT_ROOT))
            from db.database import is_db_available
            if is_db_available():
                print("Carregando batalhas do PostgreSQL...")
                return load_battles_from_db()
        except Exception as e:
            print(f"DB indisponÃ­vel ({e}), usando NDJSON...")

    return load_battles_from_ndjson(path)


def battles_summary(df: pd.DataFrame) -> None:
    total = len(df)
    print(f"Total de batalhas : {total:,}")
    print(f"PerÃ­odo           : {df['battle_time'].min().date()} â†’ {df['battle_time'].max().date()}")
    print(f"Semanas           : {df['week'].nunique()}")
    print(f"Arenas Ãºnicas     : {df['arena_name'].nunique()}")
    print(f"Faixas de trofeus :")
    for label, cnt in df["trophy_range"].value_counts().sort_index().items():
        print(f"  {label:<8} {cnt:>7,}  ({cnt/total:.1%})")
    print(f"Elixir mÃ©dio winner: {df['winner_elixir_avg'].mean():.3f}")
    print(f"Elixir mÃ©dio loser : {df['loser_elixir_avg'].mean():.3f}")

