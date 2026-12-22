"""
Rotas /api/matchup — camada fina de HTTP (Fase 1.2).
Parsing/validação e status HTTP aqui; lógica em services/matchup.py.
"""

from fastapi import APIRouter, HTTPException, Query

from app.cache import cache
from app.schemas.matchup import (
    AllCardsOut,
    CompareOut,
    CountersOut,
    MatchupStatusOut,
    MatrixOut,
)
from app.services import matchup as matchup_service

router = APIRouter(prefix="/api/matchup", tags=["matchup"])


@router.get("/status", response_model=MatchupStatusOut)
def get_status():
    return matchup_service.get_status(cache.snapshot)


@router.get("/matrix", response_model=MatrixOut)
def get_matchup_matrix(
    top_n: int = Query(15, ge=5, le=25),
    min_encounters: int = Query(100, ge=10),
):
    """Matriz NxN de win rates entre as cartas mais jogadas."""
    return matchup_service.get_matrix(cache.snapshot, top_n, min_encounters)


@router.get("/cards", response_model=AllCardsOut)
def get_all_cards():
    """Lista todas as cartas disponíveis para o deck builder."""
    return matchup_service.list_all_cards(cache.snapshot)


@router.get("/compare", response_model=CompareOut)
def compare_decks(
    my_cards: str = Query(..., description="IDs de carta separados por vírgula (até 8)"),
    opp_cards: str = Query(..., description="IDs de carta separados por vírgula (até 8)"),
    trophy_range: str | None = Query(None),
    arena_id: int | None = Query(None),
):
    """Win rates pairwise para meu deck vs deck do adversário."""
    my = [c.strip() for c in my_cards.split(",") if c.strip()][:8]
    opp = [c.strip() for c in opp_cards.split(",") if c.strip()][:8]

    if not my or not opp:
        raise HTTPException(status_code=400, detail="my_cards e opp_cards são obrigatórios")

    return matchup_service.compare_decks(cache.snapshot, my, opp, trophy_range, arena_id)


@router.get("/counters/{card_id}", response_model=CountersOut)
def get_card_counters(card_id: str, n: int = Query(8, ge=1, le=20)):
    """Melhores counters e piores matchups para uma carta específica."""
    snap = cache.snapshot  # leitura consistente: ready + stats do mesmo snapshot
    if not snap.matchup_ready or snap.matchup_stats is None:
        raise HTTPException(status_code=503, detail="Matchup stats ainda sendo computados")
    return matchup_service.get_counters(snap, card_id, n)
