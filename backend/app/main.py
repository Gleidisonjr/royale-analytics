import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.cache import cache
from app.routes import meta, decks, player, matchup, compare, recommend, live_meta, trends, pol
from app.scheduler import start_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    cache.load()
    # Em produção (Railway), o collector roda como serviço separado.
    # Defina DISABLE_SCHEDULER=true para desativar aqui.
    if not os.getenv("DISABLE_SCHEDULER", "").lower() in ("true", "1", "yes"):
        start_scheduler()
    yield


app = FastAPI(
    title="Royale Analytics API",
    description="Data science analytics for Clash Royale — 500k+ ladder battles analyzed in-house",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost:8002"],
    allow_methods=["*"],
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


@app.get("/")
def root():
    return {
        "name":           "Royale Analytics API",
        "docs":           "/docs",
        "status":         "online",
        "battles_loaded": cache.summary.get("total_battles", 0),
        "matchup_ready":  cache.matchup_ready,
    }
