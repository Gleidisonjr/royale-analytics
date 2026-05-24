from fastapi import APIRouter, HTTPException

from collection.api_client import NotFoundError, RoyaleAPIError
from app.player_service import fetch_player_profile

router = APIRouter(prefix="/api/player", tags=["player"])


@router.get("/{tag}")
async def get_player(tag: str):
    """Perfil completo de um jogador com histórico de batalhas."""
    try:
        return await fetch_player_profile(tag.lstrip("#").upper())
    except NotFoundError:
        raise HTTPException(status_code=404, detail=f"Jogador #{tag} não encontrado")
    except RoyaleAPIError as e:
        raise HTTPException(status_code=502, detail=str(e))
