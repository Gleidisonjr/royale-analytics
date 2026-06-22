import asyncio
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.cache import cache
from app.routes import meta, decks, player, matchup, compare, recommend, live_meta, trends, pol, admin, archive

log = logging.getLogger(__name__)

CACHE_RELOAD_HOURS = int(os.getenv("CACHE_RELOAD_HOURS", "2"))
CRAWL_INTERVAL_HOURS = int(os.getenv("CRAWL_INTERVAL_HOURS", "3"))
FIRST_CRAWL_DELAY_MINUTES = int(os.getenv("FIRST_CRAWL_DELAY_MINUTES", "2"))

_DEFAULT_ORIGINS = "http://localhost:5173,http://localhost:3000,http://localhost:8002,https://royale-analytics.vercel.app"
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ORIGINS).split(",") if o.strip()]


async def _reload_cache() -> None:
    await asyncio.to_thread(cache.load)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(cache.load)
    except Exception as exc:
        log.warning("Cache load falhou no startup: %s", exc)

    sched = AsyncIOScheduler(timezone="UTC")

    # Cache refresh a cada 2h
    sched.add_job(
        _reload_cache,
        IntervalTrigger(hours=CACHE_RELOAD_HOURS),
        id="cache_refresh",
        replace_existing=True,
        max_instances=1,
    )

    # Jobs de coleta — desativados se DISABLE_SCHEDULER=true
    if os.getenv("DISABLE_SCHEDULER", "").lower() not in ("true", "1", "yes"):
        from app.scheduler import _crawl_job, _rolling_archive_job, _pol_cache_refresh_job

        first_crawl = datetime.utcnow() + timedelta(minutes=FIRST_CRAWL_DELAY_MINUTES)

        sched.add_job(
            _crawl_job,
            IntervalTrigger(hours=CRAWL_INTERVAL_HOURS),
            id="auto_crawl",
            replace_existing=True,
            max_instances=1,
            next_run_time=first_crawl,
        )
        sched.add_job(
            _rolling_archive_job,
            CronTrigger(hour=3, minute=0, timezone="UTC"),
            id="rolling_archive",
            replace_existing=True,
            max_instances=1,
        )
        sched.add_job(
            _pol_cache_refresh_job,
            IntervalTrigger(hours=6),
            id="pol_cache_refresh",
            replace_existing=True,
            max_instances=1,
        )
        log.info(
            "Scheduler: crawl a cada %dh (primeiro em %d min) · archive 03h UTC · PoL 6h",
            CRAWL_INTERVAL_HOURS, FIRST_CRAWL_DELAY_MINUTES,
        )
    else:
        log.warning("Scheduler de coleta DESATIVADO (DISABLE_SCHEDULER=true)")

    sched.start()
    log.info("Scheduler iniciado — cache reload a cada %dh", CACHE_RELOAD_HOURS)

    # Expõe para o admin endpoint checar status
    import app.scheduler as _sched_module
    _sched_module.scheduler = sched

    yield
    sched.shutdown(wait=False)


app = FastAPI(
    title="Royale Analytics API",
    description="Data science analytics for Clash Royale — 500k+ ladder battles analyzed in-house",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(meta.router)
app.include_router(decks.router)
app.include_router(player.router)
app.include_router(matchup.router)
app.include_router(compare.router)
app.include_router(recommend.router)
app.include_router(live_meta.router)
app.include_router(trends.router)
app.include_router(pol.router)
app.include_router(admin.router)
app.include_router(archive.router)


@app.get("/")
def root():
    return {
        "name":           "Royale Analytics API",
        "docs":           "/docs",
        "status":         "online",
        "battles_loaded": cache.summary.get("total_battles", 0),
        "matchup_ready":  cache.matchup_ready,
    }
