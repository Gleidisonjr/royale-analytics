"""
Collector service — APScheduler standalone, sem FastAPI.
Roda como servico separado na Railway, escrevendo no mesmo PostgreSQL da API.

Variaveis de ambiente:
  DATABASE_URL          — PostgreSQL connection string (obrigatorio)
  ROYALE_API_TOKEN      — token da RoyaleAPI (obrigatorio)
  CRAWL_DELTA           — batalhas extras por ciclo (padrao: 10000)
  CRAWL_INTERVAL_HOURS  — intervalo entre coletas (padrao: 3); ignorado se CRAWL_CONTINUOUS=true
  CRAWL_CONTINUOUS      — se "true", reinicia o ciclo imediatamente apos cada conclusao
  RUN_ONCE              — se "true", executa uma vez e encerra (util para GitHub Actions)
  GITHUB_TOKEN          — PAT com contents:write (ativa archive automatico para GitHub)
  GITHUB_ARCHIVE_REPO   — ex: "Gleidisonjr/royale-analytics-data"
  KEEP_DAYS             — dias de batalhas mantidos no banco antes do archive (padrao: 3)
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv
load_dotenv(ROOT / ".env")

from db.database import create_tables, is_db_available

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger("collector")

CRAWL_DELTA          = int(os.getenv("CRAWL_DELTA", "10000"))
CRAWL_INTERVAL_HOURS = int(os.getenv("CRAWL_INTERVAL_HOURS", "3"))
CRAWL_CONTINUOUS     = os.getenv("CRAWL_CONTINUOUS", "").lower() in ("true", "1", "yes")
RUN_ONCE             = os.getenv("RUN_ONCE", "").lower() in ("true", "1", "yes")
GITHUB_TOKEN         = os.getenv("GITHUB_TOKEN", "")
GITHUB_ARCHIVE_REPO  = os.getenv("GITHUB_ARCHIVE_REPO", "")
KEEP_DAYS            = int(os.getenv("KEEP_DAYS", "3"))


async def crawl_job() -> None:
    from collection.crawler import run_crawler, db_battle_count
    try:
        current = db_battle_count()
        target  = current + CRAWL_DELTA
        log.info("Iniciando coleta: %d -> %d batalhas", current, target)
        await run_crawler(target=target)
        log.info("Ciclo concluido.")
    except Exception:
        log.exception("Erro durante a coleta:")


async def archive_job() -> None:
    """Empurra batalhas antigas ao GitHub e limpa o DB local."""
    if not GITHUB_TOKEN or not GITHUB_ARCHIVE_REPO:
        return
    from datetime import date, timedelta
    from db.database import engine
    try:
        from app.github_archive import archive_old_battles
        cutoff = date.today() - timedelta(days=KEEP_DAYS)
        log.info("[Archive] Arquivando batalhas anteriores a %s...", cutoff)
        result = await asyncio.to_thread(archive_old_battles, engine, before_date=cutoff)
        if result.get("skipped"):
            log.info("[Archive] Nada para arquivar.")
        else:
            log.info("[Archive] %d batalhas enviadas ao GitHub.", result.get("archived_battles", 0))
    except Exception:
        log.exception("[Archive] Erro:")


async def main() -> None:
    for attempt in range(1, 6):
        if is_db_available():
            break
        log.warning("Banco inacessivel (tentativa %d/5). Aguardando 10s...", attempt)
        await asyncio.sleep(10)
    else:
        log.error("Banco inacessivel apos 5 tentativas. Verifique DATABASE_URL.")
        sys.exit(1)

    log.info("Banco acessivel. Criando tabelas e indices...")
    create_tables()

    log.info("Rodando coleta inicial...")
    await crawl_job()

    if RUN_ONCE:
        log.info("RUN_ONCE=true - encerrando apos primeiro ciclo.")
        return

    if CRAWL_CONTINUOUS:
        log.info("Modo continuo ativo - coleta ininterrupta (delta: %d/ciclo)", CRAWL_DELTA)

        async def _crawl_loop() -> None:
            try:
                while True:
                    await crawl_job()
                    await asyncio.sleep(5)
            except (KeyboardInterrupt, SystemExit):
                pass

        async def _archive_loop() -> None:
            if not GITHUB_TOKEN:
                return
            log.info("[Archive] Loop ativo - archive a cada 12h + ao iniciar.")
            await archive_job()
            while True:
                await asyncio.sleep(12 * 3_600)
                await archive_job()

        try:
            await asyncio.gather(_crawl_loop(), _archive_loop())
        except (KeyboardInterrupt, SystemExit):
            pass
        log.info("Encerrando collector...")
        return

    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.interval import IntervalTrigger

    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        crawl_job,
        IntervalTrigger(hours=CRAWL_INTERVAL_HOURS),
        id="auto_crawl",
        replace_existing=True,
        max_instances=1,
    )

    if GITHUB_TOKEN:
        from apscheduler.triggers.cron import CronTrigger
        scheduler.add_job(
            archive_job,
            CronTrigger(hour=3, minute=0, timezone="UTC"),
            id="github_archive",
            replace_existing=True,
            max_instances=1,
        )
        log.info("[Archive] Job agendado - diariamente as 03h UTC.")

    scheduler.start()
    log.info(
        "Scheduler ativo - coleta a cada %dh (delta: %d batalhas/ciclo)",
        CRAWL_INTERVAL_HOURS, CRAWL_DELTA,
    )

    try:
        while True:
            await asyncio.sleep(3600)
    except (KeyboardInterrupt, SystemExit):
        log.info("Encerrando collector...")
        scheduler.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
