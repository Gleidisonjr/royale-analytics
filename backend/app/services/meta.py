"""
Lógica dos endpoints /api/meta — funções puras sobre um CacheSnapshot.

Cada função recebe o snapshot explicitamente (leitura consistente garantida
pelo padrão do 1.1) e devolve schemas Pydantic. As rotas ficam só com o HTTP.
Campos ausentes no snapshot ficam "unset" no schema — as rotas usam
`response_model_exclude_unset` para não inventar nulls no payload.
"""

from __future__ import annotations

import pandas as pd

from app.cache import CacheSnapshot
from app.schemas.meta import (
    ArenaCardOut,
    ArenaOut,
    CardLevelOut,
    CardSortBy,
    CardStatOut,
    CollectionDistOut,
    CollectionOut,
    CrownDistOut,
    DeckLevelOut,
    DeckLevelsOut,
    ElixirBinOut,
    LevelsCardsOut,
    LevelsStatusOut,
    ScatterCardOut,
    SummaryOut,
    TrophyCardOut,
)
from app.services.cards import enrich_cards
from app.utils import row_to_dict


def _rows(df: pd.DataFrame, model: type) -> list:
    """Converte linhas JSON-safe em schemas — campos ausentes ficam unset."""
    return [model(**row_to_dict(r)) for _, r in df.iterrows()]


def get_summary(snap: CacheSnapshot) -> SummaryOut:
    return SummaryOut(**snap.summary)


def list_cards(
    snap: CacheSnapshot, min_games: int, sort_by: CardSortBy, limit: int
) -> list[CardStatOut]:
    df = snap.card_stats
    if df.empty:
        return []
    df = enrich_cards(df[df["games_played"] >= min_games].copy(), snap.cards_ref)
    df = df.sort_values(sort_by.value, ascending=False).head(limit)
    return _rows(df, CardStatOut)


def list_scatter(snap: CacheSnapshot, min_games: int) -> list[ScatterCardOut]:
    df = snap.meta_scatter
    if df.empty:
        return []
    df = enrich_cards(df[df["games_played"] >= min_games].copy(), snap.cards_ref)
    return _rows(df, ScatterCardOut)


def list_cards_by_arena(
    snap: CacheSnapshot, arena_name: str | None, min_games: int, limit: int
) -> list[ArenaCardOut]:
    df = snap.card_stats_by_arena
    if df.empty:
        return []
    if arena_name:
        df = df[df["arena_name"] == arena_name]
    df = enrich_cards(df[df["games_played"] >= min_games].copy(), snap.cards_ref, ("rarity",))
    return _rows(df.head(limit), ArenaCardOut)


def list_cards_by_trophy(
    snap: CacheSnapshot, trophy_range: str | None, min_games: int, limit: int
) -> list[TrophyCardOut]:
    df = snap.card_stats_by_trophy
    if df.empty:
        return []
    if trophy_range:
        df = df[df["trophy_range"].astype(str) == trophy_range]
    df = enrich_cards(
        df[df["games_played"] >= min_games].copy(),
        snap.cards_ref,
        ("rarity", "icon_url", "elixir"),
    )
    return _rows(df.head(limit), TrophyCardOut)


def list_arenas(snap: CacheSnapshot) -> list[ArenaOut]:
    from db.database import is_db_available

    if is_db_available():
        from analytics.sql_analytics import arenas_sql
        arenas = arenas_sql()
    elif not snap.df.empty:
        arenas = (
            snap.df.groupby(["arena_id", "arena_name"])
            .size()
            .reset_index(name="battle_count")
            .sort_values("battle_count", ascending=False)
        )
    else:
        return []
    return _rows(arenas, ArenaOut)


def list_crown_distribution(snap: CacheSnapshot) -> list[CrownDistOut]:
    df = snap.crown_dist
    if df.empty:
        return []
    return _rows(df, CrownDistOut)


def list_elixir_efficiency(snap: CacheSnapshot) -> list[ElixirBinOut]:
    df = snap.elixir_eff
    if df.empty:
        return []
    df = df.copy()
    df["elixir_bin"] = df["elixir_bin"].astype(str)
    df = df[df["games"] >= 500]  # bins com pouca amostra distorcem o gráfico
    return _rows(df, ElixirBinOut)


def get_levels_status(snap: CacheSnapshot) -> LevelsStatusOut:
    return LevelsStatusOut(
        available=bool(snap.levels_available),
        rows=int(len(snap.card_stats_by_level)),
    )


def list_card_levels(
    snap: CacheSnapshot, card_id: str | None, min_games: int, limit: int
) -> LevelsCardsOut:
    if not snap.levels_available:
        return LevelsCardsOut(available=False, data=[])

    df = snap.card_stats_by_level
    df = df[df["games_played"] >= min_games]
    if card_id:
        df = df[df["card_id"] == card_id]
    df = enrich_cards(df.copy(), snap.cards_ref, ("rarity", "icon_url"))
    return LevelsCardsOut(available=True, data=_rows(df.head(limit), CardLevelOut))


def get_deck_level_winrate(snap: CacheSnapshot) -> DeckLevelsOut:
    if not snap.levels_available:
        return DeckLevelsOut(available=False, data=[])
    return DeckLevelsOut(available=True, data=_rows(snap.deck_level_wr, DeckLevelOut))


def list_collection_distribution(
    snap: CacheSnapshot, card_id: str | None, limit: int
) -> CollectionOut:
    if not snap.collection_dist_available:
        return CollectionOut(available=False, data=[])

    df = snap.card_collection_dist
    if card_id:
        df = df[df["card_id"] == card_id]
    df = enrich_cards(df.copy(), snap.cards_ref, ("card_name", "icon_url", "rarity", "elixir"))
    return CollectionOut(available=True, data=_rows(df.head(limit), CollectionDistOut))
