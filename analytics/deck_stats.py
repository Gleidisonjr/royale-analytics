"""
Estatísticas de deck: win rate por composição, sinergias entre cartas,
eficiência de elixir e arquétipos.
"""

from __future__ import annotations

from itertools import combinations

import pandas as pd

from analytics.data_loader import load_battles


# ── Helpers ───────────────────────────────────────────────────────────────────

def _deck_key(deck: list[str]) -> str:
    """Representação canônica de um deck (ordenado e separado por vírgula)."""
    return ",".join(sorted(deck))


# ── Win rate por deck exato ───────────────────────────────────────────────────

def deck_win_rates(
    df: pd.DataFrame | None = None,
    min_games: int = 10,
    trophy_range: str | None = None,
) -> pd.DataFrame:
    """
    Win rate de cada composição exata de deck (8 cartas).
    Retorna os decks mais jogados com suas estatísticas.
    """
    if df is None:
        df = load_battles()
    if trophy_range:
        df = df[df["trophy_range"] == trophy_range]

    records: list[dict] = []

    for _, row in df.iterrows():
        w_key = _deck_key(row["winner_deck"])
        l_key = _deck_key(row["loser_deck"])
        records.append({"deck_key": w_key, "deck_names": row["winner_deck_names"], "won": 1})
        records.append({"deck_key": l_key, "deck_names": row["loser_deck_names"], "won": 0})

    decks_df = pd.DataFrame(records)
    agg = (
        decks_df.groupby("deck_key")
        .agg(
            games=("won", "count"),
            wins=("won", "sum"),
            deck_names=("deck_names", "first"),
        )
        .reset_index()
    )
    agg["win_rate"] = (agg["wins"] / agg["games"]).round(4)

    return (
        agg[agg["games"] >= min_games]
        .sort_values(["games", "win_rate"], ascending=[False, False])
        .reset_index(drop=True)
    )


# ── Sinergias de cartas ───────────────────────────────────────────────────────

def card_synergies(
    df: pd.DataFrame | None = None,
    min_games: int = 50,
    trophy_range: str | None = None,
) -> pd.DataFrame:
    """
    Win rate de cada par de cartas quando jogadas juntas no mesmo deck.
    Pares com win rate muito acima da média indicam sinergia real.

    Retorna: card_a, card_b, games, win_rate, lift
      lift = win_rate do par / win_rate médio global
    """
    if df is None:
        df = load_battles()
    if trophy_range:
        df = df[df["trophy_range"] == trophy_range]

    records: list[dict] = []

    for _, row in df.iterrows():
        for deck, won in [(row["winner_deck"], 1), (row["loser_deck"], 0)]:
            for card_a, card_b in combinations(sorted(deck), 2):
                records.append({"card_a": card_a, "card_b": card_b, "won": won})

    pairs_df = pd.DataFrame(records)
    agg = (
        pairs_df.groupby(["card_a", "card_b"])
        .agg(games=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg["win_rate"] = (agg["wins"] / agg["games"]).round(4)

    global_avg = agg["win_rate"].mean()
    agg["lift"] = (agg["win_rate"] / global_avg).round(3)

    return (
        agg[agg["games"] >= min_games]
        .sort_values("win_rate", ascending=False)
        .reset_index(drop=True)
    )


# ── Elixir vs win rate ────────────────────────────────────────────────────────

def elixir_win_rate(
    df: pd.DataFrame | None = None,
    bins: int = 10,
) -> pd.DataFrame:
    """
    Agrupa batalhas por faixas de elixir médio do deck vencedor
    e calcula win rate médio.
    Útil para o scatter plot "elixir custo vs eficiência".
    """
    if df is None:
        df = load_battles()

    records: list[dict] = []

    for _, row in df.iterrows():
        records.append({"elixir_avg": row["winner_elixir_avg"], "won": 1})
        records.append({"elixir_avg": row["loser_elixir_avg"],  "won": 0})

    elixir_df = pd.DataFrame(records)
    elixir_df["elixir_bin"] = pd.cut(elixir_df["elixir_avg"], bins=bins)

    agg = (
        elixir_df.groupby("elixir_bin", observed=True)
        .agg(games=("won", "count"), wins=("won", "sum"))
        .reset_index()
    )
    agg["win_rate"] = (agg["wins"] / agg["games"]).round(4)
    agg["elixir_mid"] = agg["elixir_bin"].apply(lambda x: round(x.mid, 2))

    return agg[["elixir_bin", "elixir_mid", "games", "win_rate"]].sort_values("elixir_mid")


# ── Distribuição de coroas ────────────────────────────────────────────────────

def crown_distribution(df: pd.DataFrame | None = None) -> pd.DataFrame:
    """
    Distribuição de vitórias por número de coroas (1, 2, 3).
    Revela o ritmo do meta: agressivo (muitas vitórias por 3 coroas) vs defensivo.
    """
    if df is None:
        df = load_battles()

    crown_counts = df["winner_crowns"].value_counts().sort_index().reset_index()
    crown_counts.columns = ["crowns", "count"]
    crown_counts["pct"] = (crown_counts["count"] / crown_counts["count"].sum()).round(4)
    return crown_counts
