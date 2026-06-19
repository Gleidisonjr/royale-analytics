"""
Coleta automática de dados via APScheduler.
- Coleta BFS a cada 3 horas (pausa se DB > 70%)
- Archive diário às 3h UTC: arquiva no GitHub e mantém só os últimos 30 dias no DB
- Refresh do leaderboard PoL a cada 6 horas
"""

from __future__ import annotations

import json
import logging
import os
import sys
from datetime import date, datetime, timedelta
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
DB_PAUSE_PCT     = 55       # pausa coleta se DB acima deste % (Railway volume real ~8.5GB, limit_mb=10240 → 55% = 5.6GB = ~66% físico)
KEEP_DAYS        = int(os.getenv("KEEP_DAYS", "3"))  # dias de batalhas mantidos no banco


# ─── Jobs ─────────────────────────────────────────────────────────────────────

async def _crawl_job() -> None:
    from collection.crawler import run_crawler, db_battle_count
    from app.cache import cache
    from app.github_archive import get_db_usage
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
    from db.database import engine, is_db_available
    from sqlalchemy import text

    if not is_db_available():
        return

    cutoff = date.today() - timedelta(days=KEEP_DAYS)
    log.info("[Archive] Iniciando archive de batalhas anteriores a %s (keep_days=%d)", cutoff, KEEP_DAYS)

    # ── 0. Garante partições para os próximos 30 dias ─────────────────────────
    from app.partition_manager import is_partitioned, ensure_partitions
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


async def _pol_cache_refresh_job() -> None:
    """
    Busca os rankings PoL atuais da Supercell API e salva em analytics_cache.
    Roda a cada 6 horas para manter o leaderboard atualizado.
    """
    import httpx
    from db.database import engine, is_db_available

    if not is_db_available():
        return

    token = os.getenv("ROYALE_API_TOKEN", "")
    base  = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")
    if not token:
        log.warning("[PoL Cache] ROYALE_API_TOKEN não configurado — refresh pulado")
        return

    headers = {"Authorization": f"Bearer {token}"}
    locations = [
        ("global",    "global"),
        ("57000038",  "brazil"),
        ("57000114",  "south_korea"),
        ("57000166",  "india"),
        ("57000006",  "usa"),
    ]

    all_players: dict[str, dict] = {}

    async with httpx.AsyncClient(timeout=30.0) as client:
        for loc_id, loc_name in locations:
            url = f"{base}/locations/{loc_id}/pathoflegend/players?limit=200"
            try:
                r = await client.get(url, headers=headers)
                if r.status_code == 200:
                    items = r.json().get("items", [])
                    for item in items:
                        tag = item.get("tag", "")
                        if tag and tag not in all_players:
                            prev = item.get("previousSeasonResult") or {}
                            best = item.get("bestSeasonResult") or {}
                            clan = item.get("clan") or {}
                            all_players[tag] = {
                                "rank":              item.get("rank", 0),
                                "tag":               tag,
                                "name":              item.get("name", ""),
                                "exp_level":         item.get("expLevel", 0),
                                "pol_trophies":      item.get("trophies", 0),
                                "pol_last_league":   prev.get("leagueNumber", 0),
                                "pol_best_league":   best.get("leagueNumber", 0),
                                "pol_best_trophies": best.get("trophies", 0),
                                "clan_name":         clan.get("name"),
                                "clan_tag":          clan.get("tag"),
                                "source":            loc_name,
                            }
                    log.info("[PoL Cache] %s: %d jogadores", loc_name, len(items))
                else:
                    log.warning("[PoL Cache] %s: status %d", loc_name, r.status_code)
            except Exception as exc:
                log.warning("[PoL Cache] Erro em %s: %s", loc_name, exc)

    if not all_players:
        log.warning("[PoL Cache] Nenhum jogador obtido — cache não atualizado")
        return

    players_list = sorted(all_players.values(), key=lambda p: p["rank"])
    cache_data   = {
        "players":    players_list,
        "fetched_at": datetime.utcnow().isoformat(),
        "total":      len(players_list),
    }

    try:
        from sqlalchemy import text as _text
        with engine.begin() as conn:
            conn.execute(_text("""
                INSERT INTO analytics_cache (key, data, computed_at, battles_count)
                VALUES ('pol_live_leaderboard', CAST(:data AS JSON), :now, :count)
                ON CONFLICT (key) DO UPDATE
                SET data          = EXCLUDED.data,
                    computed_at   = EXCLUDED.computed_at,
                    battles_count = EXCLUDED.battles_count
            """), {
                "data":  json.dumps(cache_data),
                "now":   datetime.utcnow(),
                "count": len(players_list),
            })
        log.info("[PoL Cache] %d jogadores salvos em analytics_cache", len(players_list))
    except Exception:
        log.exception("[PoL Cache] Erro ao salvar no banco")


# ─── Inicialização ────────────────────────────────────────────────────────────

def start_scheduler() -> object | None:
    if not HAS_APSCHEDULER:
        log.warning("APScheduler não instalado — coleta automática desativada.")
        return None

    _sched = AsyncIOScheduler(timezone="UTC")

    _sched.add_job(
        _crawl_job,
        IntervalTrigger(hours=3),
        id="auto_crawl",
        replace_existing=True,
        max_instances=1,
    )
    _sched.add_job(
        _rolling_archive_job,
        CronTrigger(hour=3, minute=0, timezone="UTC"),
        id="rolling_archive",
        replace_existing=True,
        max_instances=1,
    )
    _sched.add_job(
        _pol_cache_refresh_job,
        IntervalTrigger(hours=6),
        id="pol_cache_refresh",
        replace_existing=True,
        max_instances=1,
    )

    _sched.start()
    log.info("Scheduler iniciado — crawl 3h · archive diário 03h UTC · PoL cache 6h")
    import sys as _sys
    _sys.modules[__name__].scheduler = _sched
    return _sched
