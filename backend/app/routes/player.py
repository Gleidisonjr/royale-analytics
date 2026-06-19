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


@router.get("/{tag}/archetype")
def get_player_archetype(tag: str):
    """Classifica o arquétipo de deck do jogador com base nas batalhas recentes."""
    clean_tag = f"#{tag.lstrip('#').upper()}"
    _empty = {"tag": clean_tag, "archetype": "Indefinido", "color": "#94a3b8",
               "avg_elixir": None, "win_rate": None, "battles": 0}
    try:
        from db.database import engine
        from sqlalchemy import text
        if engine is None:
            return _empty

        with engine.connect() as conn:
            row = conn.execute(text("""
                SELECT
                    COUNT(*) AS battles,
                    AVG(CASE WHEN winner_tag = :tag THEN winner_elixir_avg
                             ELSE loser_elixir_avg END)             AS avg_elixir,
                    SUM(CASE WHEN winner_tag = :tag THEN 1 ELSE 0 END)::float
                        / NULLIF(COUNT(*), 0)                       AS win_rate
                FROM battles
                WHERE (winner_tag = :tag OR loser_tag = :tag)
                  AND battle_time >= NOW() - INTERVAL '3 days'
            """), {"tag": clean_tag}).mappings().fetchone()

        if not row or int(row["battles"] or 0) < 5:
            return _empty

        avg_elixir = float(row["avg_elixir"]) if row["avg_elixir"] else None
        win_rate   = float(row["win_rate"])   if row["win_rate"]   else None

        if   avg_elixir is None:  archetype, color = "Indefinido",  "#94a3b8"
        elif avg_elixir < 3.0:    archetype, color = "Ultra Ciclo", "#3b82f6"
        elif avg_elixir < 3.5:    archetype, color = "Ciclo",       "#10b981"
        elif avg_elixir < 4.2:    archetype, color = "Controle",    "#f59e0b"
        else:                     archetype, color = "Beatdown",     "#ef4444"

        return {
            "tag":        clean_tag,
            "archetype":  archetype,
            "color":      color,
            "avg_elixir": round(avg_elixir, 2) if avg_elixir else None,
            "win_rate":   round(win_rate, 4)   if win_rate   else None,
            "battles":    int(row["battles"]),
        }
    except Exception as e:
        import logging
        logging.getLogger(__name__).error("archetype query failed for %s: %s", clean_tag, e)
        return _empty
