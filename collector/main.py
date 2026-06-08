"""
Collector service — APScheduler standalone, sem FastAPI.
Roda como serviço separado na Railway, escrevendo no mesmo PostgreSQL da API.

Variáveis de ambiente:
  DATABASE_URL          — PostgreSQL connection string (obrigatório)
  ROYALE_API_TOKEN      — token da RoyaleAPI (obrigatório)
  CRAWL_DELTA           — batalhas extras por ciclo (padrão: 10000)
  CRAWL_INTERVAL_HOURS  — intervalo entre coletas (padrão: 3); ignorado se CRAWL_CONTINUOUS=true
  CRAWL_CONTINUOUS      — se "true", reinicia o ciclo imediatamente após cada conclusão
  RUN_ONCE              — se "true", executa uma vez e encerra (útil para GitHub Actions)
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
from pathlib import Path

# Garante que raiz do projeto está no path
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv
load_dotenv(ROOT / ".env")

from db.database import create_tables, is_db_available

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger("collector")

CRAWL_DELTA          = int(os.getenv("CRAWL_DELTA", "10000"))
CRAWL_INTERVAL_HOURS = int(os.getenv("CRAWL_INTERVAL_HOURS", "3"))
CRAWL_CONTINUOUS     = os.getenv("CRAWL_CONTINUOUS", "").lower() in ("true", "1", "yes")
RUN_ONCE             = os.getenv("RUN_ONCE", "").lower() in ("true", "1", "yes")


async def crawl_job() -> None:
    from collection.crawler import run_crawler, db_battle_count
    try:
        current = db_battle_count()
        target  = current + CRAWL_DELTA
        log.info(f"Iniciando coleta: {current:,} → {target:,} batalhas")
        await run_crawler(target=target)
        log.info("Ciclo concluído.")
    except Exception:
        log.exception("Erro durante a coleta:")


async def main() -> None:
    # Aguarda o banco ficar disponível (até 5 tentativas com 10s de intervalo)
    for attempt in range(1, 6):
        if is_db_available():
            break
        log.warning(f"Banco inacessível (tentativa {attempt}/5). Aguardando 10s...")
        await asyncio.sleep(10)
    else:
        log.error("Banco inacessível após 5 tentativas. Verifique DATABASE_URL.")
        sys.exit(1)

    log.info("Banco acessível. Criando tabelas e índices...")
    create_tables()

    log.info("Rodando coleta inicial...")
    await crawl_job()

    if RUN_ONCE:
        log.info("RUN_ONCE=true — encerrando após primeiro ciclo.")
        return

    if CRAWL_CONTINUOUS:
        log.info(f"Modo contínuo ativo — coleta ininterrupta (delta: {CRAWL_DELTA:,}/ciclo)")
        try:
            while True:
                await crawl_job()
                await asyncio.sleep(5)
        except (KeyboardInterrupt, SystemExit):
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
    scheduler.start()
    log.info(
        f"Scheduler ativo — coleta a cada {CRAWL_INTERVAL_HOURS}h "
        f"(delta: {CRAWL_DELTA:,} batalhas/ciclo)"
    )

    try:
        while True:
            await asyncio.sleep(3600)
    except (KeyboardInterrupt, SystemExit):
        log.info("Encerrando collector...")
        scheduler.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
