"""
Win rate segmentado por nível de carta (requer winner_card_levels / loser_card_levels no NDJSON).
"""

from __future__ import annotations

import pandas as pd

from analytics.data_loader import load_battles, load_cards_ref
from analytics.stats_utils import add_wilson_columns


def _has_level_columns(df: pd.DataFrame) -> bool:
    return (
        "winner_card_levels" in df.columns
        and "loser_card_levels" in df.columns
        and df["winner_card_levels"].notna().any()
    )


def expand_decks_with_levels(df: pd.DataFrame) -> pd.DataFrame:
    """Expande batalhas para registros carta × nível × vitória."""
    if not _has_level_columns(df):
        return pd.DataFrame()

    total = len(df)
    keep = ["arena_id", "arena_name", "trophy_range", "week"]

    winner = df[keep + ["winner_deck", "winner_deck_names", "winner_card_levels"]].copy()
    winner["won"] = 1
    winner = winner.rename(columns={
        "winner_deck": "card_ids",
        "winner_deck_names": "card_names",
        "winner_card_levels": "card_levels",
    })

    loser = df[keep + ["loser_deck", "loser_deck_names", "loser_card_levels"]].copy()
    loser["won"] = 0
    loser = loser.rename(columns={
        "loser_deck": "card_ids",
        "loser_deck_names": "card_names",
        "loser_card_levels": "card_levels",
    })

    combined = pd.concat([winner, loser], ignore_index=True)
    combined = combined.explode(["card_ids", "card_names", "card_levels"]).reset_index(drop=True)
    combined = combined.rename(columns={"card_ids": "card_id", "card_names": "card_name"})
    combined["card_level"] = pd.to_numeric(combined["card_levels"], errors="coerce").fillna(0).astype(int)
    combined = combined[combined["card_level"] > 0]
    combined["total_battles"] = total
    return combined


def card_win_rate_by_level(df: pd.DataFrame | None = None, min_games: int = 50) -> pd.DataFrame:
    """Win rate por carta e nível (1–15)."""
    df = df if df is not None else load_battles()
    exp = expand_decks_with_levels(df)
    if exp.empty:
        return exp

    agg = (
        exp.groupby(["card_id", "card_name", "card_level"], observed=True)
        .agg(games_played=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg = agg[agg["games_played"] >= min_games]
    agg["win_rate"] = (agg["wins"] / agg["games_played"]).round(4)
    return add_wilson_columns(agg).sort_values(["card_name", "card_level"])


def deck_avg_level_win_rate(df: pd.DataFrame | None = None, min_games: int = 100) -> pd.DataFrame:
    """Win rate do jogador vencedor por faixa de nível médio do deck (bins de 1.0)."""
    df = df if df is not None else load_battles()
    if not _has_level_columns(df):
        return pd.DataFrame()

    rows = []
    for _, row in df.iterrows():
        w_levels = row.get("winner_card_levels") or []
        l_levels = row.get("loser_card_levels") or []
        if not w_levels or not l_levels:
            continue
        w_avg = sum(w_levels) / len(w_levels)
        l_avg = sum(l_levels) / len(l_levels)
        rows.append({"side": "winner", "avg_level": w_avg, "won": 1})
        rows.append({"side": "loser", "avg_level": l_avg, "won": 0})

    if not rows:
        return pd.DataFrame()

    exp = pd.DataFrame(rows)
    exp["level_bin"] = (exp["avg_level"].round(0)).astype(int)

    agg = (
        exp.groupby("level_bin", observed=True)
        .agg(games=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg = agg[agg["games"] >= min_games]
    agg["win_rate"] = (agg["wins"] / agg["games"]).round(4)
    agg = agg.rename(columns={"level_bin": "deck_avg_level"})
    return add_wilson_columns(agg, wins_col="wins", n_col="games")


def level_data_available(df: pd.DataFrame | None = None) -> bool:
    df = df if df is not None else load_battles()
    return _has_level_columns(df)
