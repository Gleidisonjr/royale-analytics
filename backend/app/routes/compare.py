from fastapi import APIRouter, HTTPException, Query

from app.player_service import compare_players
from collection.api_client import NotFoundError

router = APIRouter(prefix="/api/compare", tags=["compare"])


@router.get("")
async def get_compare(
    tag_a: str = Query(..., min_length=3, description="Tag jogador A"),
    tag_b: str = Query(..., min_length=3, description="Tag jogador B"),
):
    """Compara dois jogadores lado a lado com métricas para radar chart."""
    try:
        return await compare_players(tag_a, tag_b)
    except NotFoundError:
        raise HTTPException(status_code=404, detail="Um ou ambos jogadores não encontrados")
    # Demais RoyaleAPIError sobem para o handler global (app/errors.py)
