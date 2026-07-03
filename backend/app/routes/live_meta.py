"""Rotas /api/live — camada fina de HTTP (Fase 1.2). Lógica em services/live_meta.py."""

from typing import Optional

from fastapi import APIRouter, Query

from app.cache import cache
from app.schemas.live_meta import LiveCardOut, LiveDeckOut, LiveStatsOut
from app.services import live_meta as live_service

router = APIRouter(prefix="/api/live", tags=["live-meta"])


@router.get("/stats", response_model=LiveStatsOut, response_model_exclude_unset=True)
def get_live_stats(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
):
    """Resumo dos snapshots de decks coletados."""
    return live_service.get_live_stats(hours, min_trophies)


@router.get("/top-decks", response_model=list[LiveDeckOut])
def get_top_decks(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
    pol_league: Optional[int] = Query(None, ge=0, le=14),
    limit: int = Query(20, ge=1, le=100),
):
    """Decks mais usados no meta atual, agrupados por composição."""
    return live_service.list_top_decks(cache.snapshot, hours, min_trophies, pol_league, limit)


@router.get("/top-cards", response_model=list[LiveCardOut])
def get_top_cards(
    hours: int = Query(48, ge=1, le=168),
    min_trophies: int = Query(0, ge=0),
    pol_league: Optional[int] = Query(None, ge=0, le=14),
    limit: int = Query(30, ge=1, le=121),
):
    """Cards mais usados no meta atual (frequência de aparição nos decks)."""
    return live_service.list_top_cards(cache.snapshot, hours, min_trophies, pol_league, limit)
