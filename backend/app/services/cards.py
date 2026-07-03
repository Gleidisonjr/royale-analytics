"""
Enriquecimento de cartas a partir do cards_ref — definição única (Fase 1.2).
Substitui os ~15 blocos `df["x"] = df["card_id"].map(lambda cid: ref.get(...))`
espalhados pelas rotas.
"""

from __future__ import annotations

import pandas as pd

# campo de saída → (chave no cards_ref, default)
# default None significa "usa o próprio card_id" (comportamento do card_name).
_REF_FIELDS: dict[str, tuple[str, object]] = {
    "card_name": ("name", None),
    "rarity":    ("rarity", ""),
    "elixir":    ("elixirCost", 0),
    "icon_url":  ("iconUrl", ""),
}


def enrich_cards(
    df: pd.DataFrame,
    cards_ref: dict,
    fields: tuple[str, ...] = ("rarity", "elixir", "icon_url"),
) -> pd.DataFrame:
    """
    Adiciona colunas de referência a um DataFrame que tenha coluna `card_id`.
    Muta o df recebido — passe um .copy() se o original não puder mudar.
    """
    for field in fields:
        ref_key, default = _REF_FIELDS[field]
        df[field] = df["card_id"].map(
            lambda cid: cards_ref.get(str(cid), {}).get(
                ref_key, str(cid) if default is None else default
            )
        )
    return df


def card_info(card_id: str, cards_ref: dict) -> dict:
    """Dados de exibição de uma carta (para montagem de decks, comparações etc.)."""
    info = cards_ref.get(str(card_id), {})
    return {
        "id":       str(card_id),
        "name":     info.get("name", str(card_id)),
        "elixir":   info.get("elixirCost", 0),
        "rarity":   info.get("rarity", ""),
        "icon_url": info.get("iconUrl", ""),
    }
