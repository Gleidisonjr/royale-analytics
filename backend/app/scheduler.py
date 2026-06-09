"""
Coleta automática de dados via APScheduler.
- Coleta BFS a cada 3 horas
- Limpeza sazonal diária: arquiva no GitHub antes de deletar (se configurado)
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
    from apscheduler.triggers.interval import IntervalTrigger
    HAS_APSCHEDULER = True
except ImportError:
    HAS_APSCHEDULER = False


CRAWL_DELTA = 10_000   # batalhas extras por execução


def current_season_start() -> date:
    """Retorna a data de início da temporada atual (primeira segunda-feira do mês corrente)."""
    today = date.today()
    first = today.replace(day=1)
    offset = (7 - first.weekday()) % 7  # 0 se o dia 1 já é segunda
    return first + timedelta(days=offset)


# ─── Jobs ─────────────────────────────────────────────────────────────────────

async def _crawl_job() -> None:
    from collection.crawler import run_crawler, db_battle_count
    from app.cache import cache

    try:
        current = db_battle_count()
        target  = current + CRAWL_DELTA
        log.info("[Scheduler] Coleta: %d → %d batalhas", current, target)
        await run_crawler(target=target)
        log.info("[Scheduler] Recarregando cache...")
        cache.load()
    except Exception:
        log.exception("[Scheduler] Erro na coleta automática")


async def _season_cleanup_job() -> None:
    """Arquiva batalhas antigas no GitHub (se configurado) e remove do banco."""
    from db.database import engine, is_db_available
    from sqlalchemy import text

    if not is_db_available():
        return

    season_start = current_season_start()

    # Tenta arquivar no GitHub antes de deletar
    if os.getenv("GITHUB_TOKEN") and os.getenv("GITHUB_ARCHIVE_REPO"):
        try:
            from app.github_archive import archive_old_battles, get_db_usage
            usage = get_db_usage(engine)
            pct   = usage.get("pct", 0)
            log.info("[Season cleanup] DB em %.1f%% — iniciando archive no GitHub...", pct)
            result = archive_old_battles(engine, before_date=season_start)
            if not result.get("skipped"):
                log.info("[Season cleanup] Archive concluído: %s", result)
                # archive_old_battles já deletou as batalhas de semanas completas.
                # Ainda executa o DELETE abaixo para remover batalhas de semanas parciais
                # que não foram arquivadas.
        except Exception:
            log.exception("[Season cleanup] Erro no archive — prosseguindo com DELETE direto")

    # DELETE das batalhas restantes (semanas parciais ou archive não configurado)
    try:
        with engine.begin() as conn:
            result = conn.execute(
                text("DELETE FROM battles WHERE battle_time < :cutoff"),
                {"cutoff": season_start},
            )
            deleted = result.rowcount
        if deleted:
            log.info("[Season cleanup] %d batalhas removidas (anteriores a %s)", deleted, season_start)
        else:
            log.info("[Season cleanup] Nenhuma batalha a remover (cutoff: %s)", season_start)
    except Exception:
        log.exception("[Season cleanup] Erro na limpeza sazonal")


async def _pol_cache_refresh_job() -> None:
    """
    Busca os rankings PoL atuais da Supercell API e salva em analytics_cache.
    Roda a cada 6 horas para manter o leaderboard atualizado mesmo sem dados no DB.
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
                                "rank":             item.get("rank", 0),
                                "tag":              tag,
                                "name":             item.get("name", ""),
                                "exp_level":        item.get("expLevel", 0),
                                "pol_trophies":     item.get("trophies", 0),
                                "pol_last_league":  prev.get("leagueNumber", 0),
                                "pol_best_league":  best.get("leagueNumber", 0),
                                "pol_best_trophies": best.get("trophies", 0),
                                "clan_name":        clan.get("name"),
                                "clan_tag":         clan.get("tag"),
                                "source":           loc_name,
                            }
                    log.info("[PoL Cache] %s: %d jogadores obtidos", loc_name, len(items))
                else:
                    log.warning("[PoL Cache] %s: status %d", loc_name, r.status_code)
            except Exception as exc:
                log.warning("[PoL Cache] Erro em %s: %s", loc_name, exc)

    if not all_players:
        log.warning("[PoL Cache] Nenhum jogador PoL obtido — cache não atualizado")
        return

    players_list = sorted(all_players.values(), key=lambda p: p["rank"])
    cache_data = {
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
                SET data         = EXCLUDED.data,
                    computed_at  = EXCLUDED.computed_at,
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
        IntervalTrigger(days=1),
        id="season_cleanup",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.add_job(
        _pol_cache_refresh_job,
        IntervalTrigger(hours=6),
        id="pol_cache_refresh",
        replace_existing=True,
        max_instances=1,
    )

    scheduler.start()
    log.info("Scheduler iniciado — coleta 3h · limpeza sazonal diária · PoL cache 6h")
    return scheduler
