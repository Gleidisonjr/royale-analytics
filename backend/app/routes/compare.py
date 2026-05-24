from fastapi import APIRouter, HTTPException, Query

from collection.api_client import NotFoundError, RoyaleAPIError
from app.player_service import compare_players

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
    except RoyaleAPIError as e:
        raise HTTPException(status_code=502, detail=str(e))
