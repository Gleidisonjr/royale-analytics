"""
Admin endpoints — export, diagnóstico e manutenção interna.
"""
from __future__ import annotations

import gzip
import json
import logging
import os
import secrets
from datetime import date, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from db.database import engine, is_db_available

log = logging.getLogger(__name__)


def _require_admin(x_admin_token: str | None = Header(default=None)) -> None:
    """
    Proteção opt-in: se a env ADMIN_TOKEN estiver definida, todos os endpoints
    /api/admin exigem o header `X-Admin-Token` com o mesmo valor.
    Sem ADMIN_TOKEN configurado, o comportamento atual (aberto) é mantido.
    """
    expected = os.getenv("ADMIN_TOKEN", "")
    if expected and not secrets.compare_digest(x_admin_token or "", expected):
        raise HTTPException(status_code=401, detail="X-Admin-Token ausente ou inválido")


router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(_require_admin)])


def _admin_error(exc: Exception, traceback_str: str | None = None) -> dict:
    """
    Resposta de erro padronizada dos endpoints admin.
    Detalhes (mensagem/traceback) só são expostos quando ADMIN_TOKEN está
    configurado — ou seja, quando os endpoints estão protegidos. Sem token,
    o cliente recebe mensagem genérica e o detalhe fica nos logs.
    """
    if os.getenv("ADMIN_TOKEN", ""):
        out = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
        if traceback_str:
            out["traceback"] = traceback_str
        return out
    return {"ok": False, "error": "Erro interno — veja os logs do servidor."}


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
    from app.github_archive import get_db_usage, get_last_archive_status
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

    snap = cache.snapshot  # leitura consistente de múltiplos atributos
    cache_info = {
        "loaded": snap.loaded,
        "loaded_at": snap.loaded_at.isoformat() if snap.loaded_at else None,
        "total_battles": snap.summary.get("total_battles", 0),
        "cards_count": len(snap.cards_ref),
    }

    return {
        "db": db,
        "battle_count": battle_count,
        "cache": cache_info,
        "scheduler": {"running": scheduler_running, "next_crawl": next_crawl},
        "archive": get_last_archive_status(),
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
        keep_days = int(os.getenv("KEEP_DAYS", "1"))
        cutoff = date.today() - timedelta(days=keep_days)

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


@router.get("/server-ip", summary="Retorna o IP de saída deste servidor (útil para configurar token da Supercell)")
async def get_server_ip():
    """Faz uma requisição externa para descobrir o IP público de saída do servidor."""
    import httpx
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get("https://api.ipify.org?format=json")
            ip = r.json().get("ip", "desconhecido")
    except Exception:
        log.exception("[server-ip] Falha ao consultar ipify")
        ip = "erro — veja os logs do servidor"
    return {
        "outbound_ip": ip,
        "note": "Adicione este IP no portal developer.clashroyale.com para autorizar a coleta do Railway",
        "portal": "https://developer.clashroyale.com",
    }


@router.post("/reload-cache", summary="Força recarga do cache de analytics imediatamente")
async def reload_cache(background: BackgroundTasks):
    """Recarrega o cache de cards, matchups e stats sem esperar o ciclo automático."""
    import asyncio

    from app.cache import cache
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
        return _admin_error(exc)


@router.post("/truncate-snapshots", summary="EMERGÊNCIA: apaga players e current_decks completamente (repopulam no próximo crawl)")
def truncate_snapshots():
    """TRUNCATE imediato em players e current_decks. Dados se repopulam em <3h pelo crawler."""
    if not is_db_available():
        return {"error": "DB unavailable"}
    try:
        import psycopg2
        raw = engine.raw_connection()
        try:
            raw.set_isolation_level(0)
            cur = raw.cursor()
            cur.execute("TRUNCATE TABLE players RESTART IDENTITY")
            cur.execute("TRUNCATE TABLE current_decks RESTART IDENTITY")
            cur.execute("VACUUM FULL players")
            cur.execute("VACUUM FULL current_decks")
            cur.close()
        finally:
            raw.set_isolation_level(psycopg2.extensions.ISOLATION_LEVEL_DEFAULT)
            raw.close()
        log.info("[truncate-snapshots] players e current_decks truncados e vacuumados")
        return {"ok": True, "note": "players e current_decks esvaziados. Repopulam no próximo crawl (<3h)."}
    except Exception as exc:
        log.exception("[truncate-snapshots] Erro")
        return _admin_error(exc)


def _do_prune_players() -> None:
    """Background: deleta snapshots antigos de players e current_decks, depois faz VACUUM FULL."""
    try:
        with engine.begin() as conn:
            deleted_p = conn.execute(text("""
                WITH keep AS (
                    SELECT DISTINCT ON (tag) id FROM players ORDER BY tag, collected_at DESC
                )
                DELETE FROM players WHERE id NOT IN (SELECT id FROM keep)
            """)).rowcount
        log.info("[prune-players] %d snapshots de players deletados", deleted_p)

        with engine.begin() as conn:
            deleted_d = conn.execute(text("""
                WITH keep AS (
                    SELECT DISTINCT ON (player_tag) id FROM current_decks ORDER BY player_tag, collected_at DESC
                )
                DELETE FROM current_decks WHERE id NOT IN (SELECT id FROM keep)
            """)).rowcount
        log.info("[prune-players] %d snapshots de current_decks deletados", deleted_d)

        import psycopg2
        raw = engine.raw_connection()
        try:
            raw.set_isolation_level(0)
            cur = raw.cursor()
            cur.execute("VACUUM FULL players")
            cur.execute("VACUUM FULL current_decks")
            cur.close()
        finally:
            raw.set_isolation_level(psycopg2.extensions.ISOLATION_LEVEL_DEFAULT)
            raw.close()
        log.info("[prune-players] VACUUM FULL concluído em players e current_decks")
    except Exception:
        log.exception("[prune-players] Erro no background")


@router.post("/prune-players", summary="Remove snapshots antigos de jogadores (mantém só o mais recente por tag)")
def prune_players(background_tasks: BackgroundTasks):
    """
    A tabela players acumula múltiplos snapshots por jogador (um por coleta).
    Roda em background — pode levar vários minutos. Inclui VACUUM FULL automático.
    Monitore com GET /api/admin/table-sizes.
    """
    if not is_db_available():
        return {"error": "DB unavailable"}
    background_tasks.add_task(_do_prune_players)
    return {"status": "started", "note": "Prune rodando em background. Monitore com GET /api/admin/table-sizes."}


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
                    results[tbl] = f"falhou: {type(exc).__name__}"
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
        return _admin_error(exc)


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
            # (contagem prévia de linhas a deletar removida — `deleted` já vem do rowcount)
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
        return _admin_error(exc)


@router.post("/archive-debug", summary="Roda archive sincronamente e retorna resultado ou traceback")
def archive_debug(
    before_date: str | None = Query(None, description="Corte ISO YYYY-MM-DD. Padrão: hoje - 7 dias"),
):
    """Versão síncrona do archive para diagnóstico — retorna resultado completo ou stack trace."""
    import os
    import traceback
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
    except Exception as exc:
        log.exception("[archive-debug] Erro")
        return _admin_error(exc, traceback_str=traceback.format_exc())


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

    from sqlalchemy import text

    from app.partition_manager import is_partitioned
    from db.database import engine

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

        # Bugfix: get_db_usage exige o engine e não estava importada neste escopo —
        # a chamada antiga levantava NameError logo após uma migração bem-sucedida.
        from app.github_archive import get_db_usage
        usage_after = get_db_usage(engine)
        return {
            "ok":               True,
            "rows_copied":      rows_copied,
            "partitions":       partitions,
            "db_after_mb":      usage_after.get("size_mb"),
            "db_after_pct":     usage_after.get("pct"),
            "message":          "Migração concluída. battles_legacy dropada — espaço liberado.",
        }

    except Exception as exc:
        log.exception("[migrate-to-partitions] Erro")
        return _admin_error(exc, traceback_str=traceback.format_exc())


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
        log.exception("[repair-partition-indexes] Erro")
        return _admin_error(exc)



@router.post("/reset-visited", summary="Limpa visited_players para reiniciar BFS do crawler do zero")
def reset_visited():
    from db.database import engine
    with engine.begin() as conn:
        deleted = conn.execute(text("DELETE FROM visited_players")).rowcount
    return {"ok": True, "deleted": deleted, "message": "visited_players limpa — crawler vai reiniciar BFS dos seeds"}



@router.get("/test-token", summary="Testa o ROYALE_API_TOKEN contra a API da Supercell")
async def test_token():
    """Faz uma chamada real à API da Supercell e retorna o status HTTP + resposta para diagnosticar problemas de token/IP."""
    import httpx  # `os` já vem do topo do módulo
    token = os.getenv("ROYALE_API_TOKEN", "")
    base  = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")
    if not token:
        return {"ok": False, "error": "ROYALE_API_TOKEN não configurado"}
    url = f"{base}/locations/57000038/rankings/players?limit=1"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(url, headers={"Authorization": f"Bearer {token}"})
        return {
            "ok": r.status_code == 200,
            "status_code": r.status_code,
            "url": url,
            "response_preview": r.text[:300],
        }
    except Exception as exc:
        log.exception("[test-token] Erro")
        return _admin_error(exc)


@router.post("/ensure-partitions", summary="Cria partições diárias para os próximos 30 dias")
def ensure_partitions_endpoint():
    """Garante que existam partições de ontem até 30 dias no futuro. Idempotente."""

    from app.partition_manager import ensure_partitions, is_partitioned
    from db.database import engine

    if not is_partitioned(engine):
        return {"ok": False, "message": "battles não é particionada — rode /migrate-to-partitions primeiro"}

    with engine.begin() as conn:
        created = ensure_partitions(conn, days_ahead=30)
    return {"ok": True, "partitions_ensured": created}


