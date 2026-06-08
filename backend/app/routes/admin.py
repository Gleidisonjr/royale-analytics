"""
Admin endpoints — export e diagnóstico interno.
"""
from __future__ import annotations

import gzip
import json
import logging
from datetime import date, datetime, timedelta

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from db.database import engine, is_db_available

router = APIRouter(prefix="/api/admin", tags=["admin"])
log = logging.getLogger(__name__)


def _current_season_start() -> date:
    today = date.today()
    first = today.replace(day=1)
    offset = (7 - first.weekday()) % 7
    return first + timedelta(days=offset)


@router.get("/export/battles", summary="Exporta batalhas da temporada atual em NDJSON comprimido")
def export_battles():
    """Stream de batalhas em NDJSON.GZ — use para arquivar a temporada antes do reset."""
    if not is_db_available():
        return {"error": "DB unavailable"}

    def generate():
        with engine.connect() as conn:
            result = conn.execution_options(stream_results=True).execute(
                text("""
                    SELECT
                        battle_time, battle_type, game_mode,
                        winner_tag, winner_name, winner_starting_trophies,
                        winner_deck, winner_deck_names, winner_elixir_avg, winner_crowns,
                        loser_tag, loser_name, loser_starting_trophies,
                        loser_deck, loser_deck_names, loser_elixir_avg, loser_crowns,
                        arena_id, arena_name
                    FROM battles
                    ORDER BY battle_time
                """)
            )
            chunk = []
            for row in result:
                r = dict(row._mapping)
                for k, v in r.items():
                    if isinstance(v, datetime):
                        r[k] = v.isoformat()
                chunk.append(json.dumps(r, ensure_ascii=False).encode() + b"\n")
                if len(chunk) >= 5000:
                    yield gzip.compress(b"".join(chunk))
                    chunk = []
            if chunk:
                yield gzip.compress(b"".join(chunk))

    ts = datetime.utcnow().strftime("%Y%m%d_%H%M")
    filename = f"royale_battles_{ts}.ndjson.gz"
    return StreamingResponse(
        generate(),
        media_type="application/gzip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/season-info", summary="Info da temporada atual e contagem de batalhas")
def season_info():
    season_start = _current_season_start()
    battle_count = 0
    if is_db_available():
        with engine.connect() as conn:
            row = conn.execute(text("SELECT COUNT(*) AS n FROM battles")).mappings().fetchone()
            battle_count = row["n"] if row else 0
    return {
        "season_start": season_start.isoformat(),
        "battle_count": battle_count,
    }
