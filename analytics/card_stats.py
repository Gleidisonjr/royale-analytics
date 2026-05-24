"""
Estatísticas por carta: win rate, usage rate, ranking por arena / faixa de trofeus.

Lógica
------
Cada batalha gera 8 registros "won=1" (deck vencedor) e 8 "won=0" (perdedor).
Win rate   = wins / games_played
Usage rate = games_played / (2 × total_battles)  — cada batalha tem 2 decks
"""

from __future__ import annotations

import pandas as pd

from analytics.data_loader import load_battles, load_cards_ref
from analytics.stats_utils import add_wilson_columns


# ── Expansão de decks ─────────────────────────────────────────────────────────

def expand_decks(df: pd.DataFrame) -> pd.DataFrame:
    """
    Transforma batalhas em registros por carta.
    Usa pd.DataFrame.explode com múltiplas colunas (pandas ≥ 1.3).

    Retorna colunas: card_id, card_name, won, arena_id, arena_name,
                     trophy_range, week, total_battles
    """
    total = len(df)

    keep = ["arena_id", "arena_name", "trophy_range", "week"]

    winner = df[keep + ["winner_deck", "winner_deck_names"]].copy()
    winner["won"] = 1
    winner = winner.rename(columns={
        "winner_deck":       "card_ids",
        "winner_deck_names": "card_names",
    })

    loser = df[keep + ["loser_deck", "loser_deck_names"]].copy()
    loser["won"] = 0
    loser = loser.rename(columns={
        "loser_deck":       "card_ids",
        "loser_deck_names": "card_names",
    })

    combined = pd.concat([winner, loser], ignore_index=True)

    # explode paralelo: card_ids e card_names expandem juntos (pandas ≥ 1.3)
    combined = combined.explode(["card_ids", "card_names"]).reset_index(drop=True)
    combined = combined.rename(columns={"card_ids": "card_id", "card_names": "card_name"})

    combined["total_battles"] = total
    return combined


def _agg(expanded: pd.DataFrame, group_cols: list[str]) -> pd.DataFrame:
    agg = (
        expanded
        .groupby(group_cols, observed=True)
        .agg(
            games_played  = ("won", "count"),
            wins          = ("won",  "sum"),
            total_battles = ("total_battles", "first"),
        )
        .reset_index()
    )
    agg["win_rate"]   = (agg["wins"] / agg["games_played"]).round(4)
    agg["usage_rate"] = (agg["games_played"] / (2 * agg["total_battles"])).round(4)
    return add_wilson_columns(agg).sort_values("win_rate", ascending=False).reset_index(drop=True)


# ── API pública ───────────────────────────────────────────────────────────────

def card_win_rate_overall(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Win rate global de cada carta."""
    df = df if df is not None else load_battles()
    return _agg(expand_decks(df), ["card_id", "card_name"])


def card_win_rate_by_arena(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Win rate por carta segmentado por arena."""
    df = df if df is not None else load_battles()
    return _agg(expand_decks(df), ["arena_id", "arena_name", "card_id", "card_name"])


def card_win_rate_by_trophy(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Win rate por carta segmentado por faixa de trofeus."""
    df = df if df is not None else load_battles()
    return _agg(expand_decks(df), ["trophy_range", "card_id", "card_name"])


def card_win_rate_by_rarity(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """Win rate médio agrupado por raridade (common, rare, epic, legendary)."""
    df   = df if df is not None else load_battles()
    ref  = load_cards_ref()
    exp  = expand_decks(df)
    exp["rarity"] = exp["card_id"].map(lambda cid: ref.get(str(cid), {}).get("rarity", "unknown"))
    return _agg(exp, ["rarity"])


def top_cards(
    df: pd.DataFrame | None = None,
    n: int = 15,
    min_games: int = 50,
    arena_name: str | None = None,
    trophy_range: str | None = None,
    sort_by: str = "win_rate",   # "win_rate" | "usage_rate" | "games_played"
) -> pd.DataFrame:
    """
    Top N cartas com maior win rate (ou usage rate).
    Filtra por arena ou faixa de trofeus opcionalmente.
    """
    df = df if df is not None else load_battles()
    if arena_name:
        df = df[df["arena_name"] == arena_name]
    if trophy_range:
        df = df[df["trophy_range"] == trophy_range]

    stats = card_win_rate_overall(df)
    return (
        stats[stats["games_played"] >= min_games]
        .sort_values(sort_by, ascending=False)
        .head(n)
        .reset_index(drop=True)
    )


def usage_vs_winrate(
    df: pd.DataFrame | None = None,
    min_games: int = 100,
) -> pd.DataFrame:
    """
    Retorna usage_rate vs win_rate por carta — base do scatter plot de meta.
    Cartas no quadrante alto-alto são dominantes. Alto uso + baixo WR = populares mas ruins.
    """
    df = df if df is not None else load_battles()
    stats = card_win_rate_overall(df)
    result = stats[stats["games_played"] >= min_games].copy()
    avg_wr = result["win_rate"].mean()
    avg_ur = result["usage_rate"].mean()
    result["quadrant"] = result.apply(
        lambda r: (
            "Dominante"     if r["win_rate"] > avg_wr and r["usage_rate"] > avg_ur else
            "Nichada"       if r["win_rate"] > avg_wr and r["usage_rate"] < avg_ur else
            "Popular fraca" if r["win_rate"] < avg_wr and r["usage_rate"] > avg_ur else
            "Negligenciada"
        ),
        axis=1,
    )
    return result
