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

Nota: em produção o cálculo é feito em SQL (analytics/sql_analytics.py,
card_matchup_stats_sql). Esta versão pandas é o fallback usado quando o
cache carrega a partir de NDJSON.
"""

from __future__ import annotations

from collections import defaultdict

import pandas as pd

from analytics.data_loader import load_battles


def card_matchup_stats_optimized(
    df: pd.DataFrame | None = None,
    min_encounters: int = 100,
) -> pd.DataFrame:
    """
    Calcula win rate de cada par (carta_A vs carta_B) sem materializar o
    DataFrame intermediário de pares (que teria 19M+ linhas).
    Usa dicts para acumular wins diretamente — 3-5x mais rápido.

    Colunas: winner_card, loser_card, encounters, win_rate
    (win_rate = fração das vezes que winner_card apareceu no deck vencedor
     contra decks contendo loser_card)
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
