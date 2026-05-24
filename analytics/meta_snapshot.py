"""
Meta snapshot: evolução das cartas e decks ao longo do tempo.
Responde perguntas como "quais cartas ganharam ou perderam relevância
nessa semana?" — essencial para detectar impacto de patches.
"""

from __future__ import annotations

import pandas as pd

from analytics.card_stats import card_win_rate_overall, _expand_decks
from analytics.data_loader import load_battles


def meta_by_week(
    df: pd.DataFrame | None = None,
    min_games_per_week: int = 20,
) -> pd.DataFrame:
    """
    Win rate e usage rate de cada carta agrupados por semana.
    Retorna um DataFrame longo: week, card_id, card_name, win_rate, usage_rate.
    """
    if df is None:
        df = load_battles()

    exp = _expand_decks(df)
    total_by_week = df.groupby("week").size().rename("total_battles")

    agg = (
        exp.groupby(["week", "card_id", "card_name"], observed=True)
        .agg(games=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg = agg.merge(total_by_week, on="week")
    agg["win_rate"]   = (agg["wins"]  / agg["games"]).round(4)
    agg["usage_rate"] = (agg["games"] / (2 * agg["total_battles"])).round(4)

    return (
        agg[agg["games"] >= min_games_per_week]
        .sort_values(["week", "win_rate"], ascending=[True, False])
        .reset_index(drop=True)
    )


def rising_cards(
    df: pd.DataFrame | None = None,
    min_games: int = 30,
    top_n: int = 10,
) -> pd.DataFrame:
    """
    Cartas com maior crescimento de win_rate entre a semana mais antiga
    e a mais recente no dataset.

    Retorna: card_name, win_rate_old, win_rate_new, delta (em pp)
    """
    if df is None:
        df = load_battles()

    weekly = meta_by_week(df, min_games_per_week=min_games)

    weeks  = sorted(weekly["week"].unique())
    if len(weeks) < 2:
        return pd.DataFrame(columns=["card_name", "win_rate_old", "win_rate_new", "delta"])

    oldest = weekly[weekly["week"] == weeks[0]].set_index("card_name")["win_rate"]
    newest = weekly[weekly["week"] == weeks[-1]].set_index("card_name")["win_rate"]

    delta = (newest - oldest).dropna().sort_values(ascending=False)
    result = delta.reset_index()
    result.columns = ["card_name", "delta"]
    result["win_rate_new"] = result["card_name"].map(newest)
    result["win_rate_old"] = result["card_name"].map(oldest)
    result["delta"]        = result["delta"].round(4)

    return result.head(top_n).reset_index(drop=True)


def falling_cards(
    df: pd.DataFrame | None = None,
    min_games: int = 30,
    top_n: int = 10,
) -> pd.DataFrame:
    """Cartas com maior queda de win_rate (impacto de nerf ou contra-meta)."""
    if df is None:
        df = load_battles()

    result = rising_cards(df, min_games=min_games, top_n=9999)
    return result.tail(top_n).iloc[::-1].reset_index(drop=True)


def arena_meta_heatmap_data(
    df: pd.DataFrame | None = None,
    top_n_cards: int = 20,
    min_games: int = 30,
) -> pd.DataFrame:
    """
    Pivot table: linhas = arenas, colunas = cartas, valores = usage_rate.
    Usado para heatmap de popularidade por arena — mostra quais cartas
    dominam em cada faixa de progressão.
    """
    if df is None:
        df = load_battles()

    from analytics.card_stats import card_win_rate_by_arena
    by_arena = card_win_rate_by_arena(df)
    by_arena = by_arena[by_arena["games_played"] >= min_games]

    # seleciona as N cartas mais jogadas no total
    top_cards = (
        by_arena.groupby("card_name")["games_played"].sum()
        .nlargest(top_n_cards).index.tolist()
    )
    filtered = by_arena[by_arena["card_name"].isin(top_cards)]

    pivot = filtered.pivot_table(
        index="arena_name",
        columns="card_name",
        values="usage_rate",
        aggfunc="mean",
    ).fillna(0)

    return pivot
