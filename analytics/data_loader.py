"""
Carrega o NDJSON de batalhas em um DataFrame pandas limpo, tipado e enriquecido.
Ponto de entrada único para todos os módulos de analytics.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import pandas as pd

_PROJECT_ROOT = Path(__file__).parent.parent
RAW_BATTLES   = _PROJECT_ROOT / "data" / "raw" / "battles.ndjson"
SAMPLE_BATTLES = _PROJECT_ROOT / "data" / "sample" / "battles_sample.ndjson"
CARDS_REF     = _PROJECT_ROOT / "data" / "reference" / "cards.json"


def resolve_battles_path() -> Path:
    """
    Caminho do NDJSON de batalhas.
    ROYALE_BATTLES_PATH ou BATTLES_NDJSON sobrescreve; senão raw ou sample se raw ausente.
    """
    override = os.getenv("ROYALE_BATTLES_PATH") or os.getenv("BATTLES_NDJSON")
    if override:
        return Path(override)
    if RAW_BATTLES.exists():
        return RAW_BATTLES
    if SAMPLE_BATTLES.exists():
        return SAMPLE_BATTLES
    return RAW_BATTLES

TROPHY_BINS   = [0, 3000, 5000, 7000, 9000, 12000, 99_999]
TROPHY_LABELS = ["<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"]


def load_cards_ref() -> dict[str, dict]:
    """Retorna dicionário card_id (str) → {name, elixirCost, rarity, ...}"""
    if not CARDS_REF.exists():
        return {}
    return json.loads(CARDS_REF.read_text(encoding="utf-8"))


def load_battles(path: Path | None = None) -> pd.DataFrame:
    """
    Lê o NDJSON e retorna DataFrame com tipos corretos e colunas enriquecidas.
    """
    src = path or resolve_battles_path()
    if not src.exists():
        raise FileNotFoundError(
            f"Dataset não encontrado: {src}. "
            "Rode o crawler ou use data/sample/battles_sample.ndjson."
        )
    df = pd.read_json(src, lines=True)

    # parse de data sem timezone para evitar warning na conversão de Period
    df["battle_time"] = pd.to_datetime(
        df["battle_time"], format="%Y%m%dT%H%M%S.%fZ"
    ).dt.tz_localize(None)

    # faixa de trofeus baseada na média dos dois jogadores (mais justo que só winner)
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

    df["week"]       = df["battle_time"].dt.to_period("W")
    df["hour"]       = df["battle_time"].dt.hour
    df["day_of_week"] = df["battle_time"].dt.day_name()

    return df


def battles_summary(df: pd.DataFrame) -> None:
    total = len(df)
    print(f"Total de batalhas : {total:,}")
    print(f"Período           : {df['battle_time'].min().date()} → {df['battle_time'].max().date()}")
    print(f"Semanas           : {df['week'].nunique()}")
    print(f"Arenas únicas     : {df['arena_name'].nunique()}")
    print(f"Faixas de trofeus :")
    vc = df["trophy_range"].value_counts().sort_index()
    for label, cnt in vc.items():
        pct = cnt / total
        print(f"  {label:<8} {cnt:>7,}  ({pct:.1%})")
    print(f"Elixir médio winner: {df['winner_elixir_avg'].mean():.3f}")
    print(f"Elixir médio loser : {df['loser_elixir_avg'].mean():.3f}")
