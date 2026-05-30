"""
Rotas de recomendação de decks.
  POST /api/recommend          — recebe lista de cartas+níveis, retorna top decks
  GET  /api/recommend/player/{tag} — busca cartas do jogador na API e recomenda
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List

from app.cache import cache
from analytics.deck_recommender import recommend_decks
from collection.api_client import NotFoundError, RoyaleAPIError, RoyaleClient

router = APIRouter(prefix="/api/recommend", tags=["recommend"])


class CardInput(BaseModel):
    card_id: str
    level: int = Field(ge=1, le=16)


class RecommendRequest(BaseModel):
    cards: List[CardInput]
    n: int = Field(default=10, ge=1, le=30)
    min_games: int = Field(default=20, ge=1)


@router.post("")
def get_recommendations(req: RecommendRequest):
    """Retorna top N decks baseado nas cartas e níveis fornecidos."""
    cards = [{"card_id": c.card_id, "level": c.level} for c in req.cards]
    recommendations, total = recommend_decks(
        cards,
        cache.top_decks,
        n=req.n,
        min_games=req.min_games,
    )

    # enriquece com ícones e raridade das cartas
    ref = cache.cards_ref
    for rec in recommendations:
        rec["deck_cards"] = [
            {
                "id":      cid,
                "name":    ref.get(cid, {}).get("name", cid),
                "elixir":  ref.get(cid, {}).get("elixirCost", 0),
                "rarity":  ref.get(cid, {}).get("rarity", ""),
                "icon_url": ref.get(cid, {}).get("iconUrl", ""),
                "user_level": rec["user_card_levels"].get(cid, 1),
            }
            for cid in rec["deck_key"].split(",")
        ]

    return {
        "recommendations": recommendations,
        "total_eligible":  total,
        "cards_provided":  len(cards),
    }


@router.get("/player/{tag}")
async def recommend_for_player(tag: str, n: int = 10, min_games: int = 20):
    """Busca o perfil do jogador na API e recomenda os melhores decks disponíveis."""
    clean_tag = tag.lstrip("#").upper()
    try:
        async with RoyaleClient() as client:
            profile = await client.get_player(clean_tag)
    except NotFoundError:
        raise HTTPException(status_code=404, detail=f"Jogador #{clean_tag} não encontrado")
    except RoyaleAPIError as e:
        raise HTTPException(status_code=502, detail=str(e))

    raw_cards = profile.get("cards", [])
    if not raw_cards:
        raise HTTPException(status_code=422, detail="Jogador sem cartas no perfil")

    user_cards = [
        {"card_id": str(c["id"]), "level": c.get("level", 1)}
        for c in raw_cards
        if c.get("id")
    ]

    recommendations, total = recommend_decks(
        user_cards,
        cache.top_decks,
        n=n,
        min_games=min_games,
    )

    ref = cache.cards_ref
    for rec in recommendations:
        rec["deck_cards"] = [
            {
                "id":        cid,
                "name":      ref.get(cid, {}).get("name", cid),
                "elixir":    ref.get(cid, {}).get("elixirCost", 0),
                "rarity":    ref.get(cid, {}).get("rarity", ""),
                "icon_url":  ref.get(cid, {}).get("iconUrl", ""),
                "user_level": rec["user_card_levels"].get(cid, 1),
            }
            for cid in rec["deck_key"].split(",")
        ]

    return {
        "player_tag":      f"#{clean_tag}",
        "player_name":     profile.get("name", ""),
        "player_trophies": profile.get("trophies", 0),
        "cards_owned":     len(user_cards),
        "recommendations": recommendations,
        "total_eligible":  total,
    }
