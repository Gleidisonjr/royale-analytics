"""
Scheduler Railway — apenas cache reload periódico.
Coleta e archive foram migrados para GitHub Actions (zero custo).
  crawl.yml        — roda a cada 6h e escreve em royale-analytics-data
  build-analytics.yml — roda 1x/dia e publica JSONs em data/analytics/
"""

from __future__ import annotations

import logging
import os
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

log = logging.getLogger(__name__)

try:
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.cron import CronTrigger
    from apscheduler.triggers.interval import IntervalTrigger
    HAS_APSCHEDULER = True
except ImportError:
    HAS_APSCHEDULER = False


scheduler: object | None = None  # set by start_scheduler(), importable by admin

CRAWL_DELTA      = 10_000   # batalhas extras por execução
DB_PAUSE_PCT     = int(os.getenv("DB_PAUSE_PCT", "75"))  # configuravel via Railway env
KEEP_DAYS        = int(os.getenv("KEEP_DAYS", "1"))  # dias de batalhas mantidos no banco


# ─── Jobs ─────────────────────────────────────────────────────────────────────

async def _crawl_job() -> None:
    from app.cache import cache
    from app.github_archive import get_db_usage
    from collection.crawler import db_battle_count, run_crawler
    from db.database import engine

    try:
        usage = get_db_usage(engine)
        pct   = usage.get("pct", 0)
        if pct >= DB_PAUSE_PCT:
            log.warning("[Crawl] DB em %.1f%% — coleta pausada até archive liberar espaço", pct)
            return

        current = db_battle_count()
        target  = current + CRAWL_DELTA
        log.info("[Crawl] %d → %d batalhas (DB %.1f%%)", current, target, pct)
        await run_crawler(target=target)
        log.info("[Crawl] Recarregando cache...")
        cache.load()
    except Exception:
        log.exception("[Crawl] Erro na coleta automática")


async def _rolling_archive_job() -> None:
    """
    Arquiva batalhas com mais de 7 dias no GitHub e remove do banco.
    Com tabela particionada: DROP TABLE por dia (sem VACUUM — libera OS instantaneamente).
    Roda diariamente às 3h UTC.
    """
    from sqlalchemy import text

    from db.database import engine, is_db_available

    if not is_db_available():
        return

    cutoff = date.today() - timedelta(days=KEEP_DAYS)
    log.info("[Archive] Iniciando archive de batalhas anteriores a %s (keep_days=%d)", cutoff, KEEP_DAYS)

    # ── 0. Garante partições para os próximos 30 dias ─────────────────────────
    from app.partition_manager import ensure_partitions, is_partitioned
    if is_partitioned(engine):
        try:
            with engine.begin() as conn:
                ensure_partitions(conn, days_ahead=30)
        except Exception:
            log.exception("[Archive] Erro ao garantir partições futuras")

    # ── 1. Arquiva no GitHub e remove do banco ────────────────────────────────
    archived = 0
    if os.getenv("GITHUB_TOKEN") and os.getenv("GITHUB_ARCHIVE_REPO"):
        try:
            from app.github_archive import archive_old_battles
            result = archive_old_battles(engine, before_date=cutoff)
            if not result.get("skipped"):
                archived = result.get("archived_battles", 0)
                log.info(
                    "[Archive] GitHub: %d dias, %d batalhas arquivadas",
                    result.get("archived_days", 0), archived,
                )
        except Exception:
            log.exception("[Archive] Erro no upload para GitHub — prosseguindo com DELETE")

    # ── 2. Fallback: DELETE de batalhas não arquivadas (sem GitHub ou não-particionado) ─
    if not is_partitioned(engine):
        try:
            with engine.begin() as conn:
                deleted = conn.execute(
                    text("DELETE FROM battles WHERE battle_time < :cutoff"),
                    {"cutoff": cutoff},
                ).rowcount
            if deleted:
                log.info("[Archive] %d batalhas deletadas do banco (cutoff: %s)", deleted, cutoff)
        except Exception:
            log.exception("[Archive] Erro no DELETE de batalhas antigas")


# ─── Inicialização ────────────────────────────────────────────────────────────

def start_scheduler() -> object | None:
    if not HAS_APSCHEDULER:
        log.warning("APScheduler não instalado — scheduler desativado.")
        return None

    _sched = AsyncIOScheduler(timezone="UTC")

    # Crawl e archive rodando no GitHub Actions — Railway não coleta mais.
    # Mantemos apenas o scheduler para futuras tarefas de manutenção leves.

    _sched.start()
    log.info("Scheduler iniciado (coleta via GitHub Actions)")
    import sys as _sys
    _sys.modules[__name__].scheduler = _sched
    return _sched
