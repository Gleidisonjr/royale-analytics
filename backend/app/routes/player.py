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


@router.get("/{tag}/progression")
async def get_player_progression(tag: str):
    """Historical trophy snapshots for a player from the players table."""
    clean_tag = f"#{tag.lstrip('#').upper()}"
    try:
        from db.database import engine
        from sqlalchemy import text
        if engine is None:
            return {"available": False, "snapshots": []}

        with engine.connect() as conn:
            rows = conn.execute(text("""
                SELECT collected_at, trophies, best_trophies
                FROM players
                WHERE tag = :tag
                ORDER BY collected_at ASC
            """), {"tag": clean_tag}).fetchall()

        if not rows:
            return {"available": False, "snapshots": []}

        return {
            "available": True,
            "snapshots": [
                {
                    "collected_at": row[0].isoformat() if hasattr(row[0], "isoformat") else str(row[0]),
                    "trophies": row[1],
                    "best_trophies": row[2],
                }
                for row in rows
            ],
        }
    except Exception as e:
        import logging
        logging.getLogger(__name__).error("progression query failed for %s: %s", clean_tag, e)
        return {"available": False, "snapshots": []}
