"""
Admin endpoints — export, diagnóstico e manutenção interna.
"""
from __future__ import annotations

import gzip
import json
import logging
from datetime import date, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from db.database import engine, is_db_available

router = APIRouter(prefix="/api/admin", tags=["admin"])
log = logging.getLogger(__name__)


def _current_season_start() -> date:
    today = date.today()
    first = today.replace(day=1)
    offset = (7 - first.weekday()) % 7
    return first + timedelta(days=offset)


# ─── Export streaming ──────────────────────────────────────────────────────────

@router.get("/export/battles", summary="Exporta batalhas em NDJSON.GZ")
def export_battles():
    """Stream de todas as batalhas em NDJSON.GZ — use para backup manual."""
    if not is_db_available():
        return {"error": "DB unavailable"}

    def generate():
        with engine.connect() as conn:
            result = conn.execution_options(stream_results=True).execute(
                text("""
                    SELECT
                        battle_time, battle_type, game_mode,
                        winner_tag, winner_name, winner_starting_trophies,
                        winner_deck, winner_deck_names, winner_elixir_avg, winner_crowns,
                        loser_tag, loser_name, loser_starting_trophies,
                        loser_deck, loser_deck_names, loser_elixir_avg, loser_crowns,
                        arena_id, arena_name
                    FROM battles
                    ORDER BY battle_time
                """)
            )
            chunk = []
            for row in result:
                r = dict(row._mapping)
                for k, v in r.items():
                    if isinstance(v, datetime):
                        r[k] = v.isoformat()
                chunk.append(json.dumps(r, ensure_ascii=False).encode() + b"\n")
                if len(chunk) >= 5000:
                    yield gzip.compress(b"".join(chunk))
                    chunk = []
            if chunk:
                yield gzip.compress(b"".join(chunk))

    ts = datetime.utcnow().strftime("%Y%m%d_%H%M")
    filename = f"royale_battles_{ts}.ndjson.gz"
    return StreamingResponse(
        generate(),
        media_type="application/gzip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ─── Informações ───────────────────────────────────────────────────────────────

@router.get("/season-info", summary="Info da temporada atual e contagem de batalhas")
def season_info():
    season_start = _current_season_start()
    battle_count = 0
    if is_db_available():
        with engine.connect() as conn:
            row = conn.execute(text("SELECT COUNT(*) AS n FROM battles")).mappings().fetchone()
            battle_count = row["n"] if row else 0
    return {
        "season_start": season_start.isoformat(),
        "battle_count": battle_count,
    }


@router.get("/status", summary="Health check geral: DB, cache, crawler e scheduler")
def system_status():
    """Retorna visão consolidada do estado do sistema em um único request."""
    from app.cache import cache
    from app.github_archive import get_db_usage
    from app.scheduler import scheduler

    battle_count = 0
    if is_db_available():
        with engine.connect() as conn:
            row = conn.execute(text("SELECT COUNT(*) AS n FROM battles")).mappings().fetchone()
            battle_count = row["n"] if row else 0

    db = get_db_usage(engine) if is_db_available() else {"available": False}

    scheduler_running = False
    next_crawl = None
    try:
        if scheduler and scheduler.running:
            scheduler_running = True
            job = scheduler.get_job("auto_crawl")
            if job and job.next_run_time:
                next_crawl = job.next_run_time.isoformat()
    except Exception:
        pass

    cache_info = {
        "loaded": getattr(cache, "_loaded", False),
        "total_battles": getattr(cache, "total_battles", 0),
        "cards_count": len(getattr(cache, "cards", []) or []),
    }

    return {
        "db": db,
        "battle_count": battle_count,
        "cache": cache_info,
        "scheduler": {"running": scheduler_running, "next_crawl": next_crawl},
    }


@router.get("/db-usage", summary="Uso atual do banco de dados (tamanho vs. limite)")
def db_usage_endpoint():
    """Retorna tamanho do banco em MB, % de uso e se precisa de archive."""
    if not is_db_available():
        return {"available": False}
    from app.github_archive import get_db_usage
    return get_db_usage(engine)


# ─── Ações de manutenção ───────────────────────────────────────────────────────

@router.post("/archive-now", summary="Arquiva batalhas antigas no GitHub e limpa o banco")
async def archive_now(
    background: BackgroundTasks,
    before_date: str | None = Query(None, description="Corte ISO YYYY-MM-DD. Padrão: hoje - 7 dias"),
):
    """
    Arquiva batalhas anteriores a before_date no GitHub (NDJSON.GZ por semana ISO)
    e as remove do banco. Retorna imediatamente — acompanhe pelos logs do Railway.
    """
    if not is_db_available():
        return {"error": "DB unavailable"}

    import os
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {"skipped": True, "reason": "GITHUB_TOKEN ou GITHUB_ARCHIVE_REPO não configurados"}

    if before_date:
        try:
            cutoff = date.fromisoformat(before_date)
        except ValueError:
            return {"error": f"before_date inválido: {before_date!r} — use YYYY-MM-DD"}
    else:
        cutoff = date.today() - timedelta(days=7)

    from app.github_archive import archive_old_battles

    def _run():
        result = archive_old_battles(engine, before_date=cutoff)
        log.info("[archive-now] Concluído: %s", result)
        # VACUUM FULL para devolver espaço físico ao OS após o DELETE em massa
        try:
            raw = engine.raw_connection()
            try:
                raw.set_isolation_level(0)
                cur = raw.cursor()
                for tbl in ("battles", "players", "current_decks", "visited_players"):
                    try:
                        cur.execute(f"VACUUM FULL ANALYZE {tbl}")
                        log.info("[archive-now] VACUUM FULL %s OK", tbl)
                    except Exception as exc:
                        log.warning("[archive-now] VACUUM FULL %s falhou: %s", tbl, exc)
                cur.close()
            finally:
                raw.close()
        except Exception as exc:
            log.warning("[archive-now] VACUUM FULL falhou: %s", exc)

    background.add_task(_run)
    return {
        "status":  "started",
        "message": f"Archive em background para batalhas anteriores a {cutoff}.",
        "cutoff":  str(cutoff),
    }


@router.post("/trigger-crawl", summary="Dispara uma coleta BFS imediata em background")
async def trigger_crawl(background: BackgroundTasks):
    """Inicia uma coleta BFS sem esperar o próximo ciclo do scheduler."""
    from app.scheduler import _crawl_job
    background.add_task(_crawl_job)
    return {"status": "started", "message": "Coleta BFS iniciada em background"}


@router.post("/reload-cache", summary="Força recarga do cache de analytics imediatamente")
async def reload_cache(background: BackgroundTasks):
    """Recarrega o cache de cards, matchups e stats sem esperar o ciclo automático."""
    from app.cache import cache
    import asyncio
    background.add_task(asyncio.to_thread, cache.load)
    return {"status": "started", "message": "Cache recarregando em background"}


@router.post("/vacuum", summary="Executa VACUUM ANALYZE nas tabelas principais para recuperar espaço")
def vacuum_db():
    """
    Recupera espaço em disco liberado por DELETEs.
    VACUUM ANALYZE é seguro para produção (não bloqueia leituras/escritas).
    Rode após prune-players ou archive-now para que o espaço seja devolvido ao OS.
    """
    if not is_db_available():
        return {"error": "DB unavailable"}

    before = None
    after  = None
    try:
        with engine.connect() as conn:
            row = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()
            before = int(row["s"]) if row else 0

        # VACUUM precisa de conexão fora de transação (isolation_level=AUTOCOMMIT)
        raw = engine.raw_connection()
        try:
            raw.set_isolation_level(0)  # AUTOCOMMIT
            cur = raw.cursor()
            cur.execute("VACUUM ANALYZE players")
            cur.execute("VACUUM ANALYZE battles")
            cur.execute("VACUUM ANALYZE current_decks")
            cur.execute("VACUUM ANALYZE visited_players")
            cur.close()
        finally:
            raw.close()

        with engine.connect() as conn:
            row = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()
            after = int(row["s"]) if row else 0

        freed_mb = round((before - after) / 1024 / 1024, 1)
        return {
            "ok": True,
            "before_mb": round(before / 1024 / 1024, 1),
            "after_mb":  round(after  / 1024 / 1024, 1),
            "freed_mb":  freed_mb,
        }
    except Exception as exc:
        log.exception("[VACUUM] Erro")
        return {"error": str(exc)}


@router.post("/prune-players", summary="Remove snapshots antigos de jogadores (mantém só o mais recente por tag)")
def prune_players():
    """
    A tabela players acumula múltiplos snapshots por jogador (um por coleta).
    Este endpoint mantém apenas o snapshot mais recente de cada tag, liberando
    a maior parte do espaço do banco. Rode VACUUM depois para recuperar o disco.
    """
    if not is_db_available():
        return {"error": "DB unavailable"}

    try:
        with engine.connect() as conn:
            total_before = conn.execute(text("SELECT COUNT(*) AS n FROM players")).mappings().fetchone()["n"]
            unique_tags  = conn.execute(text("SELECT COUNT(DISTINCT tag) AS n FROM players")).mappings().fetchone()["n"]

        with engine.begin() as conn:
            deleted = conn.execute(text("""
                DELETE FROM players
                WHERE id NOT IN (
                    SELECT DISTINCT ON (tag) id
                    FROM players
                    ORDER BY tag, battle_time DESC
                )
            """)).rowcount

        with engine.connect() as conn:
            total_after = conn.execute(text("SELECT COUNT(*) AS n FROM players")).mappings().fetchone()["n"]

        log.info("[prune-players] %d snapshots deletados, %d únicos mantidos", deleted, unique_tags)
        return {
            "ok":           True,
            "before":       total_before,
            "after":        total_after,
            "deleted":      deleted,
            "unique_tags":  unique_tags,
            "note":         "Execute POST /api/admin/vacuum para recuperar o espaço em disco.",
        }
    except Exception as exc:
        log.exception("[prune-players] Erro")
        return {"error": str(exc)}


@router.get("/table-sizes", summary="Tamanho de cada tabela e índice no banco")
def table_sizes():
    """Mostra quais tabelas e índices estão ocupando mais espaço."""
    if not is_db_available():
        return {"error": "DB unavailable"}
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT
                relname                              AS name,
                relkind                              AS kind,
                pg_size_pretty(pg_total_relation_size(oid)) AS total_size,
                pg_total_relation_size(oid)          AS total_bytes,
                pg_size_pretty(pg_relation_size(oid))       AS table_size,
                pg_size_pretty(pg_indexes_size(oid))        AS index_size
            FROM pg_class
            WHERE relnamespace = 'public'::regnamespace
              AND relkind IN ('r','i')
            ORDER BY pg_total_relation_size(oid) DESC
            LIMIT 20
        """)).mappings().fetchall()
    return [dict(r) for r in rows]


@router.post("/vacuum-full", summary="VACUUM FULL em todas as tabelas principais — recobra espaço de rows deletadas")
def vacuum_full():
    """
    Executa VACUUM FULL em battles, players, current_decks e visited_players.
    Necessário após grandes DELETEs (archive, prune-players) para devolver
    espaço real ao OS. Bloqueia cada tabela por alguns minutos.
    """
    if not is_db_available():
        return {"error": "DB unavailable"}
    try:
        with engine.connect() as conn:
            before = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()["s"]

        tables = ["battles", "players", "current_decks", "visited_players", "analytics_cache"]
        results = {}
        raw = engine.raw_connection()
        try:
            raw.set_isolation_level(0)
            cur = raw.cursor()
            for tbl in tables:
                try:
                    cur.execute(f"VACUUM FULL ANALYZE {tbl}")
                    results[tbl] = "ok"
                    log.info("[vacuum-full] %s concluído", tbl)
                except Exception as exc:
                    results[tbl] = str(exc)
                    log.warning("[vacuum-full] %s falhou: %s", tbl, exc)
            cur.close()
        finally:
            raw.close()

        with engine.connect() as conn:
            after = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()["s"]

        freed_mb = round((before - after) / 1024 / 1024, 1)
        log.info("[vacuum-full] %.1f MB liberados", freed_mb)
        return {
            "ok": True,
            "before_mb": round(before / 1024 / 1024, 1),
            "after_mb":  round(after  / 1024 / 1024, 1),
            "freed_mb":  freed_mb,
            "tables":    results,
        }
    except Exception as exc:
        log.exception("[vacuum-full] Erro")
        return {"error": str(exc)}


@router.post("/emergency-prune", summary="EMERGÊNCIA: deleta batalhas antigas e libera espaço no disco")
def emergency_prune(days: int = Query(default=7, ge=1, le=365)):
    """
    Deleta batalhas mais antigas que `days` dias e executa VACUUM FULL na tabela
    para devolver o espaço ao sistema operacional (Railway volume).
    AVISO: VACUUM FULL bloqueia a tabela battles durante a execução (~minutos).
    """
    if not is_db_available():
        return {"error": "DB unavailable"}
    try:
        from datetime import datetime, timedelta, timezone
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        with engine.connect() as conn:
            before_db  = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()["s"]
            to_delete  = conn.execute(text("SELECT COUNT(*) AS n FROM battles WHERE battle_time < :cutoff"), {"cutoff": cutoff}).mappings().fetchone()["n"]
            total      = conn.execute(text("SELECT COUNT(*) AS n FROM battles")).mappings().fetchone()["n"]

        with engine.begin() as conn:
            deleted = conn.execute(text("DELETE FROM battles WHERE battle_time < :cutoff"), {"cutoff": cutoff}).rowcount

        # VACUUM FULL reescreve a tabela e devolve espaço ao OS
        raw = engine.raw_connection()
        try:
            raw.set_isolation_level(0)
            cur = raw.cursor()
            cur.execute("VACUUM FULL battles")
            cur.execute("VACUUM ANALYZE battles")
            cur.close()
        finally:
            raw.close()

        with engine.connect() as conn:
            after_db    = conn.execute(text("SELECT pg_database_size(current_database()) AS s")).mappings().fetchone()["s"]
            remaining   = conn.execute(text("SELECT COUNT(*) AS n FROM battles")).mappings().fetchone()["n"]

        freed_mb = round((before_db - after_db) / 1024 / 1024, 1)
        log.info("[emergency-prune] %d batalhas deletadas (>%d dias), %.1f MB liberados", deleted, days, freed_mb)
        return {
            "ok":            True,
            "cutoff_date":   cutoff.isoformat(),
            "battles_before": total,
            "battles_deleted": deleted,
            "battles_remaining": remaining,
            "before_mb":     round(before_db / 1024 / 1024, 1),
            "after_mb":      round(after_db  / 1024 / 1024, 1),
            "freed_mb":      freed_mb,
        }
    except Exception as exc:
        log.exception("[emergency-prune] Erro")
        return {"error": str(exc)}


@router.post("/archive-debug", summary="Roda archive sincronamente e retorna resultado ou traceback")
def archive_debug(
    before_date: str | None = Query(None, description="Corte ISO YYYY-MM-DD. Padrão: hoje - 7 dias"),
):
    """Versão síncrona do archive para diagnóstico — retorna resultado completo ou stack trace."""
    import traceback
    import os
    if not is_db_available():
        return {"error": "DB unavailable"}
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {"skipped": True, "reason": "GITHUB_TOKEN ou GITHUB_ARCHIVE_REPO não configurados"}
    if before_date:
        try:
            cutoff = date.fromisoformat(before_date)
        except ValueError:
            return {"error": f"before_date inválido: {before_date!r}"}
    else:
        cutoff = date.today() - timedelta(days=7)
    try:
        from app.github_archive import archive_old_battles
        result = archive_old_battles(engine, before_date=cutoff)
        return {"ok": True, "result": result}
    except Exception:
        return {"ok": False, "traceback": traceback.format_exc()}


@router.get("/test-github", summary="Testa conexão com o repositório GitHub de archive")
def test_github():
    """Verifica token, repo, e tenta upload de arquivo de teste."""
    import os
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {"ok": False, "reason": "GITHUB_TOKEN ou GITHUB_ARCHIVE_REPO não configurados"}
    from app.github_archive import test_github_connection
    return test_github_connection(token, repo)


@router.post("/refresh-pol", summary="Atualiza o cache do leaderboard PoL da Supercell API")
async def refresh_pol(background: BackgroundTasks):
    """
    Busca os rankings PoL atuais diretamente da Supercell API e salva em analytics_cache.
    O leaderboard da aba Ranqueado começa a servir esses dados imediatamente.
    """
    from app.scheduler import _pol_cache_refresh_job
    background.add_task(_pol_cache_refresh_job)
    return {"status": "started", "message": "Refresh do leaderboard PoL iniciado em background"}


# ─── Diagnóstico ───────────────────────────────────────────────────────────────

@router.get("/ranked-debug", summary="Diagnóstico do modo rankeado: DB + teste de API")
async def ranked_debug():
    """
    Retorna:
    - Quantos jogadores no DB têm pol_last_league > 0
    - Distribuição de pol_last_league
    - Resultado de chamadas de teste ao endpoint da API ranqueada
    - Uso atual do banco
    """
    import os
    import httpx

    db_stats: dict = {"available": False}
    if is_db_available():
        with engine.connect() as conn:
            total  = conn.execute(text("SELECT COUNT(*) AS n FROM players")).mappings().fetchone()
            ranked = conn.execute(text("SELECT COUNT(*) AS n FROM players WHERE pol_last_league > 0")).mappings().fetchone()
            dist   = conn.execute(text(
                "SELECT pol_last_league, COUNT(*) AS n FROM players GROUP BY pol_last_league ORDER BY pol_last_league DESC LIMIT 20"
            )).mappings().fetchall()
            cache_row = conn.execute(text(
                "SELECT computed_at, battles_count FROM analytics_cache WHERE key = 'pol_live_leaderboard'"
            )).mappings().fetchone()

        from app.github_archive import get_db_usage
        usage = get_db_usage(engine)

        db_stats = {
            "available":          True,
            "total_players":      total["n"] if total else 0,
            "ranked_players":     ranked["n"] if ranked else 0,
            "league_distribution": [{"league": r["pol_last_league"], "count": r["n"]} for r in dist],
            "pol_live_cache":     {
                "exists":     cache_row is not None,
                "fetched_at": cache_row["computed_at"].isoformat() if cache_row and cache_row["computed_at"] else None,
                "total":      cache_row["battles_count"] if cache_row else 0,
            },
            "db_usage": usage,
        }

    api_results: dict = {}
    token   = os.getenv("ROYALE_API_TOKEN", "")
    base    = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")
    headers = {"Authorization": f"Bearer {token}"}

    endpoints_to_try = [
        f"{base}/locations/global/pathoflegend/players?limit=5",
        f"{base}/locations/57000038/pathoflegend/players?limit=5",
        f"{base}/locations/global/rankings/players?limit=5",
    ]

    async with httpx.AsyncClient(timeout=10.0) as client:
        for url in endpoints_to_try:
            try:
                r = await client.get(url, headers=headers)
                api_results[url] = {
                    "status":      r.status_code,
                    "items_count": len(r.json().get("items", [])) if r.status_code == 200 else None,
                    "sample":      r.json().get("items", [])[:1] if r.status_code == 200 else r.text[:200],
                }
            except Exception as e:
                api_results[url] = {"error": str(e)}

    return {"db": db_stats, "api_probe": api_results}


@router.post("/migrate-to-partitions", summary="Migra battles para tabela particionada por dia (one-time)")
def migrate_to_partitions():
    """
    Converte battles de tabela monolítica para particionada por range diário.
    - Cria battles_new particionada
    - Cria partições para o range de dados existente + 30 dias futuros
    - Copia dados vivos
    - Swap atômico battles ↔ battles_new
    - DROP TABLE battles_legacy — libera os GBs de dead rows instantaneamente
    Chamar uma única vez após Railway reiniciar com volume ampliado.
    """
    import traceback
    from datetime import date, timedelta
    from db.database import engine
    from app.partition_manager import is_partitioned
    from sqlalchemy import text

    try:
        if is_partitioned(engine):
            return {"ok": True, "message": "battles já é particionada — nada a fazer"}

        # ── 1. Limpa tentativa anterior se necessário e cria tabela particionada ─
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE IF EXISTS battles_new CASCADE"))
            conn.execute(text("""
                CREATE TABLE battles_new (
                    id                        SERIAL,
                    battle_time               TIMESTAMP NOT NULL,
                    arena_id                  INTEGER,
                    arena_name                VARCHAR(100),
                    game_mode                 VARCHAR(50),
                    winner_tag                VARCHAR(20) NOT NULL,
                    winner_starting_trophies  INTEGER,
                    winner_trophy_change      INTEGER,
                    winner_crowns             INTEGER,
                    winner_deck               JSON,
                    winner_deck_names         JSON,
                    winner_elixir_avg         FLOAT,
                    winner_card_levels        JSON,
                    loser_tag                 VARCHAR(20),
                    loser_starting_trophies   INTEGER,
                    loser_trophy_change       INTEGER,
                    loser_crowns              INTEGER,
                    loser_deck                JSON,
                    loser_deck_names          JSON,
                    loser_elixir_avg          FLOAT,
                    loser_card_levels         JSON,
                    PRIMARY KEY (id, battle_time)
                ) PARTITION BY RANGE (battle_time)
            """))

        # ── 2. Descobre range de datas dos dados vivos ────────────────────────
        with engine.connect() as conn:
            row = conn.execute(text("""
                SELECT DATE(MIN(battle_time)), DATE(MAX(battle_time)) FROM battles
            """)).fetchone()

        today = date.today()
        min_date = (row[0] if isinstance(row[0], date) else date.fromisoformat(str(row[0]))) if row and row[0] else today
        max_date = max(
            (row[1] if isinstance(row[1], date) else date.fromisoformat(str(row[1]))) if row and row[1] else today,
            today + timedelta(days=30)
        )

        # ── 3. Cria partições diárias (battles_YYYY_MM_DD PARTITION OF battles_new) ──
        partitions = 0
        with engine.begin() as conn:
            d = min_date
            while d <= max_date:
                name  = f"battles_{d.strftime('%Y_%m_%d')}"
                start = d.isoformat()
                end   = (d + timedelta(days=1)).isoformat()
                conn.execute(text(
                    f"CREATE TABLE IF NOT EXISTS {name} "
                    f"PARTITION OF battles_new "
                    f"FOR VALUES FROM ('{start}') TO ('{end}')"
                ))
                partitions += 1
                d += timedelta(days=1)

        # ── 4. Índices na tabela particionada (propagam para novas partições) ─
        with engine.begin() as conn:
            conn.execute(text("CREATE UNIQUE INDEX ON battles_new (battle_time, winner_tag)"))
            conn.execute(text("CREATE INDEX ON battles_new (winner_tag, battle_time)"))
            conn.execute(text("CREATE INDEX ON battles_new (loser_tag, battle_time)"))
            conn.execute(text("CREATE INDEX ON battles_new (winner_starting_trophies)"))
            conn.execute(text("CREATE INDEX ON battles_new (loser_starting_trophies)"))
            conn.execute(text("CREATE INDEX ON battles_new (battle_time)"))

        # ── 5. Copia dados vivos ──────────────────────────────────────────────
        with engine.begin() as conn:
            rows_copied = conn.execute(text("""
                INSERT INTO battles_new (
                    id, battle_time, arena_id, arena_name, game_mode,
                    winner_tag, winner_starting_trophies, winner_trophy_change, winner_crowns,
                    winner_deck, winner_deck_names, winner_elixir_avg, winner_card_levels,
                    loser_tag, loser_starting_trophies, loser_trophy_change, loser_crowns,
                    loser_deck, loser_deck_names, loser_elixir_avg, loser_card_levels
                )
                SELECT
                    id, battle_time, arena_id, arena_name, game_mode,
                    winner_tag, winner_starting_trophies, winner_trophy_change, winner_crowns,
                    winner_deck, winner_deck_names, winner_elixir_avg, winner_card_levels,
                    loser_tag, loser_starting_trophies, loser_trophy_change, loser_crowns,
                    loser_deck, loser_deck_names, loser_elixir_avg, loser_card_levels
                FROM battles
                ON CONFLICT DO NOTHING
            """)).rowcount

        # ── 6. Swap atômico ───────────────────────────────────────────────────
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE battles RENAME TO battles_legacy"))
            conn.execute(text("ALTER TABLE battles_new RENAME TO battles"))

        # ── 7. Corrige sequence do id ─────────────────────────────────────────
        with engine.begin() as conn:
            conn.execute(text("""
                SELECT setval(
                    pg_get_serial_sequence('battles', 'id'),
                    COALESCE((SELECT MAX(id) FROM battles), 1) + 1
                )
            """))

        # ── 8. Drop da tabela antiga — libera GBs imediatamente ──────────────
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE battles_legacy CASCADE"))

        usage_after = get_db_usage()
        return {
            "ok":               True,
            "rows_copied":      rows_copied,
            "partitions":       partitions,
            "db_after_mb":      usage_after.get("size_mb"),
            "db_after_pct":     usage_after.get("pct"),
            "message":          "Migração concluída. battles_legacy dropada — espaço liberado.",
        }

    except Exception:
        return {"ok": False, "traceback": traceback.format_exc()}


@router.post("/repair-partition-indexes", summary="Recria índices UNIQUE nas partições de battles")
def repair_partition_indexes():
    """
    Recria o índice UNIQUE (battle_time, winner_tag) no parent particionado.
    Isso propaga automaticamente para todas as partições filhas existentes e futuras.
    """
    from db.database import engine
    try:
        with engine.begin() as conn:
            # Remove índices duplicados/quebrados nas partições filhas
            rows = conn.execute(text("""
                SELECT indexname FROM pg_indexes
                WHERE tablename LIKE 'battles_202%'
                  AND indexdef LIKE '%battle_time%winner_tag%'
            """)).fetchall()
            for row in rows:
                conn.execute(text(f"DROP INDEX IF EXISTS {row[0]}"))

            # Remove índice no parent se existir
            conn.execute(text("""
                DROP INDEX IF EXISTS battles_battle_time_winner_tag_idx
            """))
            conn.execute(text("""
                DROP INDEX IF EXISTS battles_new_battle_time_winner_tag_idx
            """))

        # Recria no parent — propaga para todas as partições automaticamente
        with engine.begin() as conn:
            conn.execute(text("""
                CREATE UNIQUE INDEX battles_uq_time_winner
                ON battles (battle_time, winner_tag)
            """))
        return {"ok": True, "message": "Índice UNIQUE recriado em battles e todas as partições"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


@router.post("/test-insert", summary="Testa INSERT na tabela battles particionada e deleta em seguida")
def test_insert():
    from db.database import engine
    from datetime import datetime
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO battles (battle_time, game_mode, arena_id, arena_name,
                    winner_tag, winner_crowns, loser_tag, loser_crowns)
                VALUES (:bt, 'test', 1, 'test', '#TEST001', 3, '#TEST002', 0)
                ON CONFLICT (battle_time, winner_tag) DO NOTHING
            """), {"bt": datetime.utcnow()})
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM battles WHERE winner_tag = '#TEST001'"))
        return {"ok": True, "message": "INSERT e DELETE funcionaram — tabela particionada OK"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


@router.post("/reset-visited", summary="Limpa visited_players para reiniciar BFS do crawler do zero")
def reset_visited():
    from db.database import engine
    with engine.begin() as conn:
        deleted = conn.execute(text("DELETE FROM visited_players")).rowcount
    return {"ok": True, "deleted": deleted, "message": "visited_players limpa — crawler vai reiniciar BFS dos seeds"}


@router.post("/ensure-partitions", summary="Cria partições diárias para os próximos 30 dias")
def ensure_partitions_endpoint():
    """Garante que existam partições de ontem até 30 dias no futuro. Idempotente."""
    from db.database import engine
    from app.partition_manager import is_partitioned, ensure_partitions
    from sqlalchemy import text

    if not is_partitioned(engine):
        return {"ok": False, "message": "battles não é particionada — rode /migrate-to-partitions primeiro"}

    with engine.begin() as conn:
        created = ensure_partitions(conn, days_ahead=30)
    return {"ok": True, "partitions_ensured": created}


@router.get("/sample-battle-modes", summary="Busca battle log de um player e retorna os game modes encontrados")
async def sample_battle_modes():
    """Diagnóstico: mostra quais gameMode.name a API retorna para um top player ranked."""
    import httpx, os
    token = os.getenv("ROYALE_API_TOKEN", "")
    base  = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")
    if not token:
        return {"error": "ROYALE_API_TOKEN não configurado"}

    headers = {"Authorization": f"Bearer {token}"}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(f"{base}/locations/global/pathoflegend/players?limit=1", headers=headers)
            r.raise_for_status()
            players = r.json().get("items", [])
            if not players:
                return {"error": "Sem players no leaderboard PoL"}

            tag = players[0]["tag"].lstrip("#")
            r2 = await client.get(f"{base}/players/%23{tag}/battlelog", headers=headers)
            r2.raise_for_status()
            battles = r2.json()

        modes = {}
        for b in battles:
            mode = b.get("gameMode", {}).get("name", "unknown")
            modes[mode] = modes.get(mode, 0) + 1

        return {
            "player_tag": f"#{tag}",
            "total_battles_in_log": len(battles),
            "mode_counts": modes,
            "ladder_modes_expected": ["Ladder", "Ranked", "ladder", "Ranked1v1_NewArena"],
            "sample_battle": battles[0] if battles else None,
        }
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/crawl-debug", summary="Testa pipeline completo: battle log → normalize → DB insert")
async def crawl_debug():
    """Busca battle log do top PoL player, normaliza e tenta inserir no banco."""
    import httpx, os, traceback
    token = os.getenv("ROYALE_API_TOKEN", "")
    base  = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")
    if not token:
        return {"error": "ROYALE_API_TOKEN nao configurado"}

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(f"{base}/locations/global/pathoflegend/players?limit=1", headers={"Authorization": f"Bearer {token}"})
            r.raise_for_status()
            players = r.json().get("items", [])
            if not players:
                return {"error": "Sem players no leaderboard PoL"}
            tag = players[0]["tag"].lstrip("#")
            r2 = await client.get(f"{base}/players/%23{tag}/battlelog", headers={"Authorization": f"Bearer {token}"})
            r2.raise_for_status()
            raw_battles = r2.json()

        from collection.crawler import normalize_battle, db_insert_battles, LADDER_MODES
        normalized, reasons = [], {}
        for raw in raw_battles:
            mode = raw.get("gameMode", {}).get("name", "")
            if mode not in LADDER_MODES:
                reasons[f"mode:{mode}"] = reasons.get(f"mode:{mode}", 0) + 1
                continue
            team = raw.get("team", [])
            opp  = raw.get("opponent", [])
            if not team or not opp:
                reasons["no_team_opp"] = reasons.get("no_team_opp", 0) + 1
                continue
            t, o = team[0], opp[0]
            if t.get("crowns", 0) == o.get("crowns", 0):
                reasons["draw"] = reasons.get("draw", 0) + 1
                continue
            tc, oc = t.get("cards", []), o.get("cards", [])
            if len(tc) < 8 or len(oc) < 8:
                reasons[f"cards<8:{len(tc)},{len(oc)}"] = reasons.get(f"cards<8:{len(tc)},{len(oc)}", 0) + 1
                continue
            record = normalize_battle(raw)
            if record:
                normalized.append(record)

        insert_result, insert_error = 0, None
        try:
            insert_result = db_insert_battles(normalized)
        except Exception as exc:
            insert_error = traceback.format_exc()

        return {
            "player_tag": f"#{tag}",
            "raw_battles": len(raw_battles),
            "normalized": len(normalized),
            "filter_reasons": reasons,
            "db_insert_result": insert_result,
            "insert_error": insert_error,
        }
    except Exception as exc:
        return {"error": traceback.format_exc()}


@router.get("/seed-debug", summary="Testa collect_seeds: quantos jogadores a API retorna como ponto de partida")
async def seed_debug():
    """Chama collect_seeds e reporta quantos seeds foram coletados sem rodar BFS."""
    import traceback
    try:
        import sys
        from pathlib import Path
        sys.path.insert(0, str(Path(__file__).parent.parent.parent.parent / "collection"))
        from api_client import RoyaleClient
        from collection.crawler import collect_seeds
        async with RoyaleClient() as client:
            seeds = await collect_seeds(client)
        return {
            "seed_count": len(seeds),
            "first_5": seeds[:5],
            "error": None,
        }
    except Exception:
        return {"seed_count": 0, "first_5": [], "error": traceback.format_exc()}


@router.post("/mini-crawl", summary="Roda 1 batch BFS síncrono (10 seeds) e retorna contagem exata inserida")
async def mini_crawl():
    """Diagnóstico: processa 10 seeds do global PoL de forma síncrona e retorna resultado real."""
    import traceback, asyncio
    try:
        import sys
        from pathlib import Path
        sys.path.insert(0, str(Path(__file__).parent.parent.parent.parent / "collection"))
        from api_client import RoyaleClient
        from collection.crawler import (
            collect_seeds, process_player, db_insert_battles, db_battle_count,
        )

        before = db_battle_count()

        async with RoyaleClient() as client:
            seeds = await collect_seeds(client)
            seeds_sample = seeds[:10]
            sem = asyncio.Semaphore(5)
            tasks = [process_player(client, t, sem) for t in seeds_sample]
            results = await asyncio.gather(*tasks)

        b_batch, seen_keys = [], set()
        for battles, _p, _d, _opp in results:
            for b in battles:
                k = f"{b['winner_tag']}|{b['battle_time']}"
                if k not in seen_keys:
                    seen_keys.add(k)
                    b_batch.append(b)

        inserted = db_insert_battles(b_batch)
        after = db_battle_count()

        return {
            "seeds_processed": len(seeds_sample),
            "normalized_battles": len(b_batch),
            "db_inserted": inserted,
            "db_before": before,
            "db_after": after,
            "error": None,
        }
    except Exception:
        return {"error": traceback.format_exc()}
