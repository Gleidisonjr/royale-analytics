"""
Coleta automática de dados via APScheduler.
Expande o BFS a cada 3 horas e recarrega o cache ao concluir.
Limpeza semanal remove batalhas anteriores ao início da temporada atual.
"""

from __future__ import annotations

import logging
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

log = logging.getLogger(__name__)

try:
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.interval import IntervalTrigger
    HAS_APSCHEDULER = True
except ImportError:
    HAS_APSCHEDULER = False


CRAWL_DELTA = 10_000   # batalhas extras por execução


def current_season_start() -> date:
    """Retorna a data de início da temporada atual (primeira segunda-feira do mês corrente)."""
    today = date.today()
    first = today.replace(day=1)
    # weekday(): segunda=0 ... domingo=6
    offset = (7 - first.weekday()) % 7  # 0 se o dia 1 já é segunda
    return first + timedelta(days=offset)


async def _crawl_job() -> None:
    from collection.crawler import run_crawler, db_battle_count
    from app.cache import cache

    try:
        current = db_battle_count()
        target  = current + CRAWL_DELTA
        log.info(f"[Scheduler] Coleta: {current:,} → {target:,} batalhas")
        await run_crawler(target=target)
        log.info("[Scheduler] Recarregando cache...")
        cache.load()
    except Exception:
        log.exception("[Scheduler] Erro na coleta automática")


async def _season_cleanup_job() -> None:
    """Remove batalhas anteriores ao início da temporada atual para manter o DB enxuto."""
    from db.database import engine, is_db_available
    from sqlalchemy import text

    if not is_db_available():
        return

    season_start = current_season_start()
    try:
        with engine.begin() as conn:
            result = conn.execute(text(
                "DELETE FROM battles WHERE battle_time < :cutoff"
            ), {"cutoff": season_start})
            deleted = result.rowcount
        if deleted:
            log.info(f"[Season cleanup] {deleted:,} batalhas antigas removidas (anteriores a {season_start})")
        else:
            log.info(f"[Season cleanup] Nenhuma batalha a remover (cutoff: {season_start})")
    except Exception:
        log.exception("[Season cleanup] Erro na limpeza sazonal")


def start_scheduler() -> object | None:
    if not HAS_APSCHEDULER:
        log.warning("APScheduler não instalado — coleta automática desativada.")
        return None

    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        _crawl_job,
        IntervalTrigger(hours=3),
        id="auto_crawl",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.add_job(
        _season_cleanup_job,
        IntervalTrigger(days=1),   # verifica diariamente; só deleta no virada de temporada
        id="season_cleanup",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.start()
    log.info("Scheduler iniciado — coleta a cada 3h · limpeza sazonal diária")
    return scheduler
