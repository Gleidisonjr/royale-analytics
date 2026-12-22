"""Lógica dos endpoints /api/decks — funções puras sobre um CacheSnapshot (Fase 1.2)."""

from __future__ import annotations

from app.cache import CacheSnapshot
from app.schemas.decks import DeckCardOut, SynergyPairOut, TopDeckOut
from app.services.cards import card_info
from app.utils import json_safe


def list_top_decks(snap: CacheSnapshot, min_games: int, limit: int) -> list[TopDeckOut]:
    df = snap.top_decks
    if df.empty:
        return []
    df = df[df["games"] >= min_games].head(limit)

    ref = snap.cards_ref
    results = []
    for _, row in df.iterrows():
        deck_ids = row["deck_key"].split(",")
        cards = [card_info(cid, ref) for cid in deck_ids]
        results.append(TopDeckOut(
            deck_key=row["deck_key"],
            deck_names=row["deck_names"],
            deck_cards=[DeckCardOut(**c) for c in cards],
            games=int(row["games"]),
            wins=int(row["wins"]),
            win_rate=json_safe(row["win_rate"]),
            avg_elixir=round(sum(c["elixir"] for c in cards) / 8, 2),
        ))
    return results


def list_synergies(snap: CacheSnapshot, min_games: int, limit: int) -> list[SynergyPairOut]:
    df = snap.synergies
    if df.empty:
        return []
    df = df[df["games"] >= min_games].head(limit)

    ref = snap.cards_ref
    results = []
    for _, row in df.iterrows():
        a = card_info(row["card_a"], ref)
        b = card_info(row["card_b"], ref)
        results.append(SynergyPairOut(
            card_a_id=a["id"],
            card_a_name=a["name"],
            card_a_icon=a["icon_url"],
            card_b_id=b["id"],
            card_b_name=b["name"],
            card_b_icon=b["icon_url"],
            games=int(row["games"]),
            win_rate=json_safe(row["win_rate"]),
            lift=json_safe(row["lift"]),
        ))
    return results
