import asyncio
import os
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.cache import cache
from app.routes import meta, decks, player, matchup, compare, recommend, live_meta, trends, pol, admin
from app.scheduler import start_scheduler

CACHE_RELOAD_HOURS = int(os.getenv("CACHE_RELOAD_HOURS", "2"))

_DEFAULT_ORIGINS = "http://localhost:5173,http://localhost:3000,http://localhost:8002"
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", _DEFAULT_ORIGINS).split(",") if o.strip()]


async def _reload_cache() -> None:
    await asyncio.to_thread(cache.load)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.to_thread(cache.load)
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("Cache load falhou no startup (disco cheio?): %s", exc)

    refresh = AsyncIOScheduler(timezone="UTC")
    refresh.add_job(
        _reload_cache,
        IntervalTrigger(hours=CACHE_RELOAD_HOURS),
        id="cache_refresh",
        replace_existing=True,
        max_instances=1,
    )
    refresh.start()

    if not os.getenv("DISABLE_SCHEDULER", "").lower() in ("true", "1", "yes"):
        start_scheduler()

    yield
    refresh.shutdown(wait=False)


app = FastAPI(
    title="Royale Analytics API",
    description="Data science analytics for Clash Royale — 500k+ ladder battles analyzed in-house",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET"],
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


@app.get("/")
def root():
    return {
        "name":           "Royale Analytics API",
        "docs":           "/docs",
        "status":         "online",
        "battles_loaded": cache.summary.get("total_battles", 0),
        "matchup_ready":  cache.matchup_ready,
    }
