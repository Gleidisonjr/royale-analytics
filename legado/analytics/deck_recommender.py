"""
Recomenda os melhores decks para um jogador com base nas cartas e níveis que ele possui.

Algoritmo:
  1. Filtra decks onde o usuário tem TODAS as 8 cartas
  2. Calcula nível médio do usuário naquele deck
  3. Score = win_rate × (0.7 + 0.3 × user_avg_level / MAX_LEVEL)
     — decks onde o usuário tem cartas mais fortes recebem bônus
  4. Retorna top N ordenados por score
"""

from __future__ import annotations

import pandas as pd

MAX_CARD_LEVEL = 16


def recommend_decks(
    user_cards: list[dict],
    top_decks: pd.DataFrame,
    n: int = 10,
    min_games: int = 20,
) -> tuple[list[dict], int]:
    """
    Parâmetros
    ----------
    user_cards : lista de {card_id: str, level: int}
    top_decks  : DataFrame de deck_win_rates (cache.top_decks)
    n          : número de recomendações a retornar
    min_games  : ignora decks com menos que este número de jogos

    Retorna
    -------
    (recommendations, total_eligible)
    """
    if top_decks.empty or not user_cards:
        return [], 0

    user_ids    = {str(c["card_id"]) for c in user_cards}
    user_levels = {str(c["card_id"]): int(c.get("level", 1)) for c in user_cards}

    results: list[dict] = []

    for _, row in top_decks.iterrows():
        if int(row.get("games", 0)) < min_games:
            continue

        deck_ids = set(str(row["deck_key"]).split(","))
        if not deck_ids.issubset(user_ids):
            continue

        levels_in_deck = [user_levels.get(cid, 1) for cid in deck_ids]
        user_avg_level = sum(levels_in_deck) / len(levels_in_deck)

        win_rate = float(row["win_rate"])
        level_factor = user_avg_level / MAX_CARD_LEVEL
        score = win_rate * (0.7 + 0.3 * level_factor)

        deck_names = row.get("deck_names")
        if isinstance(deck_names, str):
            import json as _json
            try:
                deck_names = _json.loads(deck_names)
            except Exception:
                deck_names = []

        results.append({
            "deck_key":        str(row["deck_key"]),
            "deck_names":      deck_names or [],
            "win_rate":        round(win_rate, 4),
            "games":           int(row.get("games", 0)),
            "user_avg_level":  round(user_avg_level, 1),
            "user_card_levels": {
                cid: user_levels.get(cid, 1)
                for cid in sorted(deck_ids)
            },
            "score":           round(score, 4),
        })

    total_eligible = len(results)
    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:n], total_eligible
