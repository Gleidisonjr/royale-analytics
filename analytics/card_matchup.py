"""
Matriz de matchup carta vs carta.

Para cada batalha, cruzamos cada carta do deck vencedor com cada carta do
deck perdedor (produto cartesiano 8×8 = 64 pares por batalha).
O resultado é uma matriz N×N onde matrix[A][B] = win rate de A quando
B está no deck adversário. Isso revela counters, synergias e fraquezas.

Atenção estatística
-------------------
"A countera B" ≠ A derrota B isoladamente — significa que decks contendo
A tendem a vencer decks contendo B. Há confundidores (outras cartas do deck).
Para uma análise mais limpa, controle por trophy_range.
"""

from __future__ import annotations

from collections import defaultdict
from itertools import product as cartesian

import numpy as np
import pandas as pd

from analytics.data_loader import load_battles


def _build_matchup_records(df: pd.DataFrame) -> pd.DataFrame:
    """
    Expande o DataFrame de batalhas em pares (carta_winner × carta_loser).
    Cada par representa: winner_card "superou" loser_card nessa batalha.
    """
    records: list[dict] = []

    for _, row in df.iterrows():
        w_deck = row["winner_deck"]
        l_deck = row["loser_deck"]
        arena  = row["arena_name"]
        trange = row["trophy_range"]

        for w_card, l_card in cartesian(w_deck, l_deck):
            records.append({
                "winner_card": w_card,
                "loser_card":  l_card,
                "arena_name":  arena,
                "trophy_range": trange,
            })

    return pd.DataFrame(records)


def build_matchup_records_fast(df: pd.DataFrame) -> pd.DataFrame:
    """
    Versão vetorizada usando numpy — mais rápida para datasets grandes.
    """
    w_decks  = df["winner_deck"].tolist()
    l_decks  = df["loser_deck"].tolist()
    arenas   = df["arena_name"].tolist()
    tranges  = df["trophy_range"].tolist()

    winner_cards, loser_cards, arena_list, trange_list = [], [], [], []

    for w_deck, l_deck, arena, trange in zip(w_decks, l_decks, arenas, tranges):
        pairs = list(cartesian(w_deck, l_deck))
        winner_cards.extend(p[0] for p in pairs)
        loser_cards.extend(p[1] for p in pairs)
        arena_list.extend([arena] * len(pairs))
        trange_list.extend([trange] * len(pairs))

    return pd.DataFrame({
        "winner_card":  winner_cards,
        "loser_card":   loser_cards,
        "arena_name":   arena_list,
        "trophy_range": trange_list,
    })


def card_matchup_stats(
    df: pd.DataFrame | None = None,
    trophy_range: str | None = None,
    arena_name: str | None = None,
    min_encounters: int = 30,
) -> pd.DataFrame:
    """
    Retorna DataFrame com win rate de cada par (carta_A vs carta_B).

    Colunas: winner_card, loser_card, encounters, win_rate
    (win_rate = fração das vezes que winner_card apareceu no deck vencedor
     contra decks contendo loser_card)
    """
    if df is None:
        df = load_battles()
    if trophy_range:
        df = df[df["trophy_range"] == trophy_range]
    if arena_name:
        df = df[df["arena_name"] == arena_name]

    pairs = build_matchup_records_fast(df)

    # total de encounters (A vs B) = aparições de A como winner contra B + B como winner contra A
    wins = (
        pairs.groupby(["winner_card", "loser_card"])
        .size()
        .reset_index(name="a_wins_vs_b")
    )
    # inverso: quantas vezes loser_card venceu winner_card
    losses = (
        pairs.groupby(["loser_card", "winner_card"])
        .size()
        .reset_index(name="b_wins_vs_a")
        .rename(columns={"loser_card": "winner_card", "winner_card": "loser_card"})
    )

    merged = wins.merge(losses, on=["winner_card", "loser_card"], how="outer").fillna(0)
    merged["a_wins_vs_b"] = merged["a_wins_vs_b"].astype(int)
    merged["b_wins_vs_a"] = merged["b_wins_vs_a"].astype(int)
    merged["encounters"]  = merged["a_wins_vs_b"] + merged["b_wins_vs_a"]
    merged["win_rate"]    = (merged["a_wins_vs_b"] / merged["encounters"]).round(4)

    return (
        merged[merged["encounters"] >= min_encounters]
        [["winner_card", "loser_card", "encounters", "win_rate"]]
        .sort_values("win_rate", ascending=False)
        .reset_index(drop=True)
    )


def matchup_matrix(
    df: pd.DataFrame | None = None,
    card_names: dict[str, str] | None = None,
    trophy_range: str | None = None,
    min_encounters: int = 30,
    top_n_cards: int = 20,
) -> pd.DataFrame:
    """
    Retorna uma matriz N×N (pivot) de win rates para uso em heatmap.

    Linhas   = carta do deck vencedor
    Colunas  = carta do deck perdedor
    Valores  = win rate (0 a 1)
    """
    if df is None:
        df = load_battles()

    stats = card_matchup_stats(df, trophy_range=trophy_range, min_encounters=min_encounters)

    # restringe às N cartas mais frequentes para a matriz ficar legível
    top_cards = (
        pd.concat([stats["winner_card"], stats["loser_card"]])
        .value_counts()
        .head(top_n_cards)
        .index.tolist()
    )
    stats = stats[
        stats["winner_card"].isin(top_cards) & stats["loser_card"].isin(top_cards)
    ]

    matrix = stats.pivot(index="winner_card", columns="loser_card", values="win_rate")

    # substitui IDs por nomes se o dicionário for fornecido
    if card_names:
        matrix.index   = [card_names.get(i, i) for i in matrix.index]
        matrix.columns = [card_names.get(c, c) for c in matrix.columns]

    return matrix


def best_counters(
    card_id: str,
    df: pd.DataFrame | None = None,
    n: int = 10,
    min_encounters: int = 30,
) -> pd.DataFrame:
    """
    Retorna as N cartas que mais perdem contra card_id
    (ou seja, os melhores counters de card_id no deck adversário).
    """
    if df is None:
        df = load_battles()

    stats = card_matchup_stats(df, min_encounters=min_encounters)
    return (
        stats[stats["winner_card"] == card_id]
        .sort_values("win_rate", ascending=False)
        .head(n)
        .reset_index(drop=True)
    )


def card_matchup_stats_optimized(
    df: pd.DataFrame | None = None,
    min_encounters: int = 100,
) -> pd.DataFrame:
    """
    Versão otimizada sem DataFrame intermediário de 19M+ linhas.
    Usa dicts para acumular wins diretamente — 3-5x mais rápido.
    """
    if df is None:
        df = load_battles()

    win_counts: dict[tuple, int] = defaultdict(int)

    for w_deck, l_deck in zip(df["winner_deck"].tolist(), df["loser_deck"].tolist()):
        for wc in w_deck:
            for lc in l_deck:
                win_counts[(wc, lc)] += 1

    records = []
    seen: set[tuple] = set()
    for (a, b), a_wins in win_counts.items():
        if (b, a) in seen:
            continue
        seen.add((a, b))
        b_wins     = win_counts.get((b, a), 0)
        encounters = a_wins + b_wins
        if encounters < min_encounters:
            continue
        records.append({
            "winner_card": a,
            "loser_card":  b,
            "encounters":  encounters,
            "win_rate":    round(a_wins / encounters, 4),
        })
        if b_wins > 0:
            records.append({
                "winner_card": b,
                "loser_card":  a,
                "encounters":  encounters,
                "win_rate":    round(b_wins / encounters, 4),
            })

    return (
        pd.DataFrame(records)
        .sort_values("win_rate", ascending=False)
        .reset_index(drop=True)
    )


def worst_matchups(
    card_id: str,
    df: pd.DataFrame | None = None,
    n: int = 10,
    min_encounters: int = 30,
) -> pd.DataFrame:
    """
    Retorna as N cartas que mais derrotam card_id
    (ou seja, quando card_id está no deck perdedor).
    """
    if df is None:
        df = load_battles()

    stats = card_matchup_stats(df, min_encounters=min_encounters)
    return (
        stats[stats["loser_card"] == card_id]
        .sort_values("win_rate", ascending=False)
        .head(n)
        .reset_index(drop=True)
    )
