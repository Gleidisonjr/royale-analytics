"""
Coleta automática de dados via APScheduler.
Expande o BFS a cada 6 horas e recarrega o cache ao concluir.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

log = logging.getLogger(__name__)

try:
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.interval import IntervalTrigger
    HAS_APSCHEDULER = True
except ImportError:
    HAS_APSCHEDULER = False


BATTLES_FILE = Path(__file__).parent.parent.parent / "data" / "raw" / "battles.ndjson"
CRAWL_DELTA  = 5_000   # batalhas extras por execução


async def _crawl_job() -> None:
    from collection.crawler import run_crawler
    from app.cache import cache

    try:
        current = sum(1 for _ in BATTLES_FILE.open(encoding="utf-8")) if BATTLES_FILE.exists() else 0
        target  = current + CRAWL_DELTA
        log.info(f"[Scheduler] Coleta: {current:,} → {target:,} batalhas")
        await run_crawler(target=target)
        log.info("[Scheduler] Recarregando cache...")
        cache.load()
    except Exception:
        log.exception("[Scheduler] Erro na coleta automática")


def start_scheduler() -> object | None:
    if not HAS_APSCHEDULER:
        log.warning("APScheduler não instalado — coleta automática desativada. Instale com: pip install apscheduler")
        return None

    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        _crawl_job,
        IntervalTrigger(hours=6),
        id="auto_crawl",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.start()
    log.info("Scheduler iniciado — coleta automática a cada 6h")
    return scheduler
