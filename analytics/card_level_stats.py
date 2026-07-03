"""
Win rate segmentado por nível de carta (1–16, nível máximo atual).
Requer winner_card_levels / loser_card_levels no dataset.
"""

from __future__ import annotations

import pandas as pd

from analytics.data_loader import load_battles
from analytics.stats_utils import add_wilson_columns

MAX_CARD_LEVEL = 16


def _has_level_columns(df: pd.DataFrame) -> bool:
    return bool(
        "winner_card_levels" in df.columns
        and "loser_card_levels" in df.columns
        and df["winner_card_levels"].notna().any()
    )


def expand_decks_with_levels(df: pd.DataFrame) -> pd.DataFrame:
    """Expande batalhas para registros carta × nível × vitória."""
    if not _has_level_columns(df):
        return pd.DataFrame()

    total = len(df)
    keep  = ["arena_id", "arena_name", "trophy_range", "week"]

    winner = df[keep + ["winner_deck", "winner_deck_names", "winner_card_levels"]].copy()
    winner["won"] = 1
    winner = winner.rename(columns={
        "winner_deck":        "card_ids",
        "winner_deck_names":  "card_names",
        "winner_card_levels": "card_levels",
    })

    loser = df[keep + ["loser_deck", "loser_deck_names", "loser_card_levels"]].copy()
    loser["won"] = 0
    loser = loser.rename(columns={
        "loser_deck":        "card_ids",
        "loser_deck_names":  "card_names",
        "loser_card_levels": "card_levels",
    })

    combined = pd.concat([winner, loser], ignore_index=True)
    combined = combined.dropna(subset=["card_levels"])
    if combined.empty:
        return pd.DataFrame()

    combined = combined.explode(["card_ids", "card_names", "card_levels"]).reset_index(drop=True)
    combined = combined.rename(columns={"card_ids": "card_id", "card_names": "card_name"})
    combined["card_level"] = pd.to_numeric(combined["card_levels"], errors="coerce").fillna(0).astype(int)

    # filtra só níveis válidos
    combined = combined[(combined["card_level"] >= 1) & (combined["card_level"] <= MAX_CARD_LEVEL)]
    combined["total_battles"] = total
    return combined


def card_win_rate_by_level(df: pd.DataFrame | None = None, min_games: int = 50) -> pd.DataFrame:
    """Win rate por carta e nível (1–16)."""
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


def card_level_profile(card_id: str, df: pd.DataFrame | None = None, min_games: int = 20) -> pd.DataFrame:
    """
    Retorna win_rate para todos os níveis (1–16) de uma carta específica.
    Útil para mostrar curva de performance por nível no recomendador.
    """
    df = df if df is not None else load_battles()
    exp = expand_decks_with_levels(df)
    if exp.empty:
        return pd.DataFrame()

    exp = exp[exp["card_id"] == card_id]
    agg = (
        exp.groupby("card_level", observed=True)
        .agg(games_played=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg = agg[agg["games_played"] >= min_games]
    agg["win_rate"] = (agg["wins"] / agg["games_played"]).round(4)

    # garante todos os níveis 1-16 representados (NaN onde não há dados)
    all_levels = pd.DataFrame({"card_level": range(1, MAX_CARD_LEVEL + 1)})
    return all_levels.merge(agg, on="card_level", how="left")


def deck_avg_level_win_rate(df: pd.DataFrame | None = None, min_games: int = 100) -> pd.DataFrame:
    """Win rate do vencedor por faixa de nível médio do deck (bins inteiros)."""
    df = df if df is not None else load_battles()
    if not _has_level_columns(df):
        return pd.DataFrame()

    def is_list(x) -> bool:
        return isinstance(x, list) and len(x) > 0

    mask = df["winner_card_levels"].apply(is_list) & df["loser_card_levels"].apply(is_list)
    sub  = df[mask]
    if sub.empty:
        return pd.DataFrame()

    w_avg = sub["winner_card_levels"].apply(lambda x: sum(x) / len(x))
    l_avg = sub["loser_card_levels"].apply(lambda x: sum(x) / len(x))
    winner_df = pd.DataFrame({"avg_level": w_avg.values, "won": 1})
    loser_df  = pd.DataFrame({"avg_level": l_avg.values, "won": 0})
    exp = pd.concat([winner_df, loser_df], ignore_index=True)
    exp["level_bin"] = exp["avg_level"].round(0).astype(int)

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


def card_collection_distribution() -> pd.DataFrame:
    """
    Ownership level distribution from players.cards_collection.
    Uses the most recent snapshot per player.
    Returns: card_id (str), card_level (int), count (int), pct (float).
    """
    try:
        from sqlalchemy import text

        from db.database import engine
        if engine is None:
            return pd.DataFrame()

        sql = text("""
            SELECT
                card->>'id'           AS card_id,
                (card->>'level')::int AS card_level,
                COUNT(*)              AS count
            FROM (
                SELECT DISTINCT ON (tag) tag, cards_collection
                FROM players
                WHERE cards_collection IS NOT NULL
                  AND json_typeof(cards_collection) = 'array'
                ORDER BY tag, collected_at DESC
            ) latest
            CROSS JOIN LATERAL json_array_elements(latest.cards_collection) AS card
            WHERE card->>'id' IS NOT NULL
              AND card->>'level' IS NOT NULL
              AND (card->>'level')::int BETWEEN 1 AND 16
            GROUP BY 1, 2
            ORDER BY 1, 2
        """)

        with engine.connect() as conn:
            rows = conn.execute(sql).fetchall()

        if not rows:
            return pd.DataFrame()

        df = pd.DataFrame(rows, columns=["card_id", "card_level", "count"])
        df["card_level"] = df["card_level"].astype(int)
        df["count"] = df["count"].astype(int)
        totals = df.groupby("card_id")["count"].transform("sum")
        df["pct"] = (df["count"] / totals).round(4)
        return df
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning("card_collection_distribution failed: %s", e)
        return pd.DataFrame()
