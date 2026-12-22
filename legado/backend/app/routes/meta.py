"""
Rotas /api/meta — camada fina de HTTP (Fase 1.2).
Validação de query params aqui; lógica em services/meta.py; contratos em schemas/meta.py.
`response_model_exclude_unset`: campos que a origem não produz (ex.: wilson no
caminho SQL) somem da resposta em vez de virar null — mantém o payload atual.
"""

from typing import Optional

from fastapi import APIRouter, Query

from app.cache import cache
from app.schemas.meta import (
    ArenaCardOut,
    ArenaOut,
    CardSortBy,
    CardStatOut,
    CollectionOut,
    CrownDistOut,
    DeckLevelsOut,
    ElixirBinOut,
    LevelsCardsOut,
    LevelsStatusOut,
    ScatterCardOut,
    SummaryOut,
    TrophyCardOut,
)
from app.services import meta as meta_service

router = APIRouter(prefix="/api/meta", tags=["meta"])


@router.get("/summary", response_model=SummaryOut)
def get_summary():
    """Resumo geral do dataset."""
    return meta_service.get_summary(cache.snapshot)


@router.get("/cards", response_model=list[CardStatOut], response_model_exclude_unset=True)
def get_card_stats(
    min_games: int = Query(200, ge=1),
    sort_by: CardSortBy = Query(CardSortBy.win_rate),
    limit: int = Query(30, ge=1, le=121),
):
    """Top cartas ordenadas por win_rate, usage_rate ou games_played."""
    return meta_service.list_cards(cache.snapshot, min_games, sort_by, limit)


@router.get("/scatter", response_model=list[ScatterCardOut], response_model_exclude_unset=True)
def get_meta_scatter(min_games: int = Query(200, ge=1)):
    """Dados para o scatter plot Usage Rate × Win Rate."""
    return meta_service.list_scatter(cache.snapshot, min_games)


@router.get("/cards/by-arena", response_model=list[ArenaCardOut], response_model_exclude_unset=True)
def get_cards_by_arena(
    arena_name: Optional[str] = Query(None),
    min_games: int = Query(50, ge=1),
    limit: int = Query(20, ge=1, le=121),
):
    """Win rate por carta filtrado por arena."""
    return meta_service.list_cards_by_arena(cache.snapshot, arena_name, min_games, limit)


@router.get("/cards/by-trophy", response_model=list[TrophyCardOut], response_model_exclude_unset=True)
def get_cards_by_trophy(
    trophy_range: Optional[str] = Query(None),
    min_games: int = Query(50, ge=1),
    limit: int = Query(20, ge=1, le=121),
):
    """Win rate por carta filtrado por faixa de troféus."""
    return meta_service.list_cards_by_trophy(cache.snapshot, trophy_range, min_games, limit)


@router.get("/arenas", response_model=list[ArenaOut])
def get_arenas():
    """Lista de arenas disponíveis no dataset."""
    return meta_service.list_arenas(cache.snapshot)


@router.get("/crowns", response_model=list[CrownDistOut], response_model_exclude_unset=True)
def get_crown_distribution():
    """Distribuição de coroas do vencedor."""
    return meta_service.list_crown_distribution(cache.snapshot)


@router.get("/elixir", response_model=list[ElixirBinOut], response_model_exclude_unset=True)
def get_elixir_efficiency():
    """Win rate por faixa de elixir médio do deck."""
    return meta_service.list_elixir_efficiency(cache.snapshot)


@router.get("/levels/status", response_model=LevelsStatusOut)
def get_levels_status():
    """Disponibilidade dos dados de nível de carta."""
    return meta_service.get_levels_status(cache.snapshot)


@router.get("/levels/cards", response_model=LevelsCardsOut, response_model_exclude_unset=True)
def get_card_levels(
    card_id: Optional[str] = Query(None),
    min_games: int = Query(30, ge=1),
    limit: int = Query(200, ge=1, le=2000),
):
    """Win rate por carta segmentado por nível."""
    return meta_service.list_card_levels(cache.snapshot, card_id, min_games, limit)


@router.get("/levels/deck", response_model=DeckLevelsOut, response_model_exclude_unset=True)
def get_deck_level_winrate():
    """Win rate por nível médio do deck vencedor."""
    return meta_service.get_deck_level_winrate(cache.snapshot)


@router.get("/levels/collection", response_model=CollectionOut, response_model_exclude_unset=True)
def get_card_collection_distribution(
    card_id: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=10000),
):
    """Distribuição de níveis das cartas na base de jogadores."""
    return meta_service.list_collection_distribution(cache.snapshot, card_id, limit)
