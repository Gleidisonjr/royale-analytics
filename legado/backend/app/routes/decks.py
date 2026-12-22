"""Rotas /api/decks — camada fina de HTTP (Fase 1.2). Lógica em services/decks.py."""

from fastapi import APIRouter, Query

from app.cache import cache
from app.schemas.decks import SynergyPairOut, TopDeckOut
from app.services import decks as decks_service

router = APIRouter(prefix="/api/decks", tags=["decks"])


@router.get("/top", response_model=list[TopDeckOut])
def get_top_decks(
    min_games: int = Query(5, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    """Top decks por número de partidas com win rate."""
    return decks_service.list_top_decks(cache.snapshot, min_games, limit)


@router.get("/synergies", response_model=list[SynergyPairOut])
def get_synergies(
    min_games: int = Query(100, ge=1),
    limit: int = Query(30, ge=1, le=200),
):
    """Pares de cartas com maior sinergia (win rate quando jogadas juntas)."""
    return decks_service.list_synergies(cache.snapshot, min_games, limit)
