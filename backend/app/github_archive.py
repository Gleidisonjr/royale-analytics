"""
GitHub Archive — arquiva batalhas antigas em um repositório GitHub e as remove do banco.

Variáveis de ambiente necessárias:
  GITHUB_TOKEN          — Personal Access Token com escopo contents:write
  GITHUB_ARCHIVE_REPO   — ex: "gleidsonjunior/royale-analytics-data"

Opcionais:
  DB_SIZE_LIMIT_MB      — tamanho total do banco em MB (padrão: 8192 para Railway ~8 GB)
  ARCHIVE_THRESHOLD_PCT — % de uso para disparar archive automático (padrão: 80)
"""
from __future__ import annotations

import base64
import gzip
import io
import json
import logging
import os
from datetime import date, datetime, timedelta

import httpx
from sqlalchemy import text
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

log = logging.getLogger(__name__)

_GITHUB_API = "https://api.github.com"

# Status da última execução do archive (em memória — zera a cada deploy).
# Exposto em GET /api/admin/status para monitorar se o job das 03:00 UTC rodou.
_last_run: dict = {"status": "never_ran"}


def get_last_archive_status() -> dict:
    """Retorna o status da última execução do archive neste processo."""
    return dict(_last_run)


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


# ─── Monitoramento de uso do banco ────────────────────────────────────────────

def get_db_usage(engine) -> dict:
    """Retorna tamanho atual do banco em bytes e % de uso em relação ao limite configurado."""
    try:
        with engine.connect() as conn:
            row = conn.execute(
                text("SELECT pg_database_size(current_database()) AS size_bytes")
            ).mappings().fetchone()
            size_bytes = int(row["size_bytes"]) if row else 0

        limit_mb = _env_int("DB_SIZE_LIMIT_MB", 8192)   # Railway hobby ~8 GB real
        threshold = _env_int("ARCHIVE_THRESHOLD_PCT", 80)
        limit_bytes = limit_mb * 1024 * 1024
        pct = round(size_bytes / limit_bytes * 100, 1) if limit_bytes else 0

        return {
            "available": True,
            "size_bytes": size_bytes,
            "size_mb": round(size_bytes / 1024 / 1024, 1),
            "limit_mb": limit_mb,
            "pct": pct,
            "threshold_pct": threshold,
            "needs_archive": pct >= threshold,
        }
    except Exception as exc:
        log.error("[DB Usage] %s", exc)
        return {"available": False, "error": str(exc)}


# ─── GitHub API helpers ────────────────────────────────────────────────────────

def _gh_headers(token: str) -> dict:
    return {
        "Authorization": f"token {token}",
        "Accept": "application/vnd.github.v3+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def _get_file_sha(repo: str, path: str, token: str) -> str | None:
    """Retorna o SHA do arquivo no GitHub (necessário para atualizar arquivo existente)."""
    try:
        r = httpx.get(
            f"{_GITHUB_API}/repos/{repo}/contents/{path}",
            headers=_gh_headers(token),
            timeout=10.0,
        )
        if r.status_code == 200:
            return r.json().get("sha")
    except Exception:
        pass
    return None


def _ensure_repo_initialized(repo: str, token: str) -> bool:
    """
    Garante que o repo tenha ao menos um commit (branch main inicializada).
    Necessário para repos recém-criados e vazios.
    """
    # Verifica se já tem commits
    try:
        r = httpx.get(
            f"{_GITHUB_API}/repos/{repo}/git/refs/heads/main",
            headers=_gh_headers(token),
            timeout=10.0,
        )
        if r.status_code == 200:
            return True  # branch main já existe
    except Exception:
        pass

    # Cria README.md inicial para inicializar o repo
    log.info("[GitHub Archive] Inicializando repo vazio %s com README...", repo)
    content = (
        "# Royale Analytics — Dataset\n\n"
        "Batalhas arquivadas automaticamente pelo [Royale Analytics](https://github.com/Gleidisonjr/royale-analytics).\n\n"
        "Estrutura: `data/battles/{ano}/week{semana}/battles_{ano}_W{semana}.ndjson.gz`\n"
    )
    payload = {
        "message": "chore: inicializa repositório de dados",
        "content": base64.b64encode(content.encode()).decode("ascii"),
    }
    try:
        r = httpx.put(
            f"{_GITHUB_API}/repos/{repo}/contents/README.md",
            headers=_gh_headers(token),
            json=payload,
            timeout=30.0,
        )
        ok = r.status_code in (200, 201)
        if not ok:
            log.error("[GitHub Archive] Falha ao inicializar repo: %s %s", r.status_code, r.text[:200])
        return ok
    except Exception as exc:
        log.error("[GitHub Archive] Exceção ao inicializar repo: %s", exc)
        return False


class _RetryablePushError(Exception):
    """Falha transitória de upload (rede, 5xx, 429, 409) — vale repetir com backoff."""


@retry(
    retry=retry_if_exception_type(_RetryablePushError),
    stop=stop_after_attempt(4),
    wait=wait_exponential(multiplier=2, min=2, max=30),
    reraise=True,
)
def _push_attempt(repo: str, path: str, data: bytes, token: str, message: str) -> None:
    """
    Uma tentativa de PUT na Contents API. Levanta:
    - _RetryablePushError para falhas transitórias (o decorator repete até 4x
      com backoff exponencial 2s → 30s);
    - RuntimeError para erros definitivos (401/403/422 — repetir não resolve).
    O SHA é rebuscado a cada tentativa para não estagnar num 409 (conflito).
    """
    payload: dict = {
        "message": message,
        "content": base64.b64encode(data).decode("ascii"),
        "branch": "main",
    }
    sha = _get_file_sha(repo, path, token)
    if sha:
        payload["sha"] = sha

    try:
        r = httpx.put(
            f"{_GITHUB_API}/repos/{repo}/contents/{path}",
            headers=_gh_headers(token),
            json=payload,
            timeout=300.0,
        )
    except httpx.HTTPError as exc:
        log.warning("[GitHub Archive] PUT %s falhou (rede: %s) — retry com backoff", path, exc)
        raise _RetryablePushError(f"rede: {exc}") from exc

    if r.status_code in (200, 201):
        return
    if r.status_code == 409 or r.status_code == 429 or r.status_code >= 500:
        log.warning("[GitHub Archive] PUT %s → HTTP %s — retry com backoff", path, r.status_code)
        raise _RetryablePushError(f"HTTP {r.status_code}")
    # 4xx definitivo (token inválido, sem permissão, payload rejeitado)
    raise RuntimeError(f"HTTP {r.status_code}: {r.text[:300]}")


def _push_to_github(repo: str, path: str, data: bytes, token: str, message: str) -> bool:
    """Cria ou atualiza um arquivo no GitHub via Contents API, com retry automático."""
    try:
        _push_attempt(repo, path, data, token, message)
        log.info("[GitHub Archive] %s enviado com sucesso (%d KB)", path, len(data) // 1024)
        return True
    except Exception as exc:
        log.error("[GitHub Archive] PUT %s falhou definitivamente: %s", path, exc)
        return False


def test_github_connection(token: str, repo: str) -> dict:
    """Testa a conexão com o GitHub: verifica token, repo, e tenta criar um arquivo de teste."""
    try:
        # 1. Verifica acesso ao repo
        r = httpx.get(
            f"{_GITHUB_API}/repos/{repo}",
            headers=_gh_headers(token),
            timeout=10.0,
        )
        if r.status_code != 200:
            return {"ok": False, "step": "repo_access", "status": r.status_code, "detail": r.text[:200]}

        repo_info = r.json()

        # 2. Inicializa se vazio
        initialized = _ensure_repo_initialized(repo, token)
        if not initialized:
            return {"ok": False, "step": "init_repo", "detail": "Falha ao inicializar repo vazio"}

        # 3. Testa upload de arquivo pequeno
        test_content = json.dumps({"test": True, "ts": datetime.utcnow().isoformat()}).encode()
        ok = _push_to_github(repo, ".archive-test.json", test_content, token, "test: verifica conexão do archive")

        return {
            "ok": ok,
            "repo": repo,
            "default_branch": repo_info.get("default_branch"),
            "private": repo_info.get("private"),
            "initialized": initialized,
            "upload_test": ok,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


# ─── Serialização ─────────────────────────────────────────────────────────────

def _rows_to_ndjson_gz(rows) -> bytes:
    lines = []
    for row in rows:
        r = dict(row._mapping)
        for k, v in r.items():
            if isinstance(v, datetime):
                r[k] = v.isoformat()
        lines.append(json.dumps(r, ensure_ascii=False).encode() + b"\n")
    return gzip.compress(b"".join(lines), compresslevel=9)


# ─── Archive principal ────────────────────────────────────────────────────────

def archive_old_battles(engine, before_date: date) -> dict:
    """
    Exporta para GitHub batalhas anteriores a `before_date` em chunks de 6 HORAS e as
    deleta do banco. 4 arquivos por dia (T00, T06, T12, T18) mantém cada arquivo
    bem abaixo do limite de 100 MB da GitHub Contents API.

    Estrutura: data/battles/{ano}/{mes:02d}/{dia:02d}/battles_{data}_T{hh}.ndjson.gz

    Registra o resultado em `_last_run` (visível em GET /api/admin/status).
    """
    global _last_run
    started = datetime.utcnow()
    _last_run = {
        "status": "running",
        "started_at": started.isoformat(),
        "before_date": str(before_date),
    }
    try:
        result = _archive_old_battles(engine, before_date)
    except Exception as exc:
        _last_run = {
            "status": "error",
            "started_at": started.isoformat(),
            "finished_at": datetime.utcnow().isoformat(),
            "before_date": str(before_date),
            "error": f"{type(exc).__name__}: {exc}",
        }
        raise

    if result.get("skipped"):
        status = "skipped"
    elif result.get("error"):
        status = "error"
    elif result.get("failed_days"):
        status = "partial"  # alguns dias não subiram — ficam no banco para a próxima
    else:
        status = "ok"

    finished = datetime.utcnow()
    _last_run = {
        "status": status,
        "started_at": started.isoformat(),
        "finished_at": finished.isoformat(),
        "duration_s": round((finished - started).total_seconds(), 1),
        "before_date": str(before_date),
        "archived_days": result.get("archived_days", 0),
        "failed_days": result.get("failed_days", 0),
        "archived_battles": result.get("archived_battles", 0),
        "deleted_battles": result.get("deleted_battles", 0),
        "reason": result.get("reason") or result.get("error"),
    }
    return result


def _archive_old_battles(engine, before_date: date) -> dict:
    """Implementação do archive — use `archive_old_battles` (registra status)."""
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {"skipped": True, "reason": "GITHUB_TOKEN ou GITHUB_ARCHIVE_REPO não configurados"}

    log.info("[GitHub Archive] Iniciando para batalhas < %s em %s", before_date, repo)

    if not _ensure_repo_initialized(repo, token):
        return {"error": "Não foi possível inicializar o repositório GitHub"}

    with engine.connect() as conn:
        days = conn.execute(text("""
            SELECT DISTINCT DATE(battle_time AT TIME ZONE 'UTC') AS battle_date
            FROM battles
            WHERE battle_time < :cutoff
            ORDER BY battle_date
        """), {"cutoff": before_date}).scalars().fetchall()

    if not days:
        log.info("[GitHub Archive] Nenhuma batalha a arquivar antes de %s", before_date)
        return {"archived_days": 0, "failed_days": 0, "archived_battles": 0, "deleted_battles": 0, "files": []}

    total_archived = 0
    total_deleted  = 0
    failed_days    = 0
    files: list[dict] = []

    for day in days:
        day_start = day if isinstance(day, date) else date.fromisoformat(str(day))
        day_end   = day_start + timedelta(days=1)

        if day_end > before_date:
            continue  # dia ainda não completo

        # 4 janelas de 6h — cada arquivo fica ~20-30 MB, seguro para a GitHub Contents API
        windows = [
            (datetime(day_start.year, day_start.month, day_start.day,  0, 0),
             datetime(day_start.year, day_start.month, day_start.day,  6, 0), "T00"),
            (datetime(day_start.year, day_start.month, day_start.day,  6, 0),
             datetime(day_start.year, day_start.month, day_start.day, 12, 0), "T06"),
            (datetime(day_start.year, day_start.month, day_start.day, 12, 0),
             datetime(day_start.year, day_start.month, day_start.day, 18, 0), "T12"),
            (datetime(day_start.year, day_start.month, day_start.day, 18, 0),
             datetime(day_start.year, day_start.month, day_start.day) + timedelta(days=1), "T18"),
        ]

        day_ok    = True
        day_count = 0

        for win_start, win_end, tag in windows:
            buf       = io.BytesIO()
            row_count = 0

            with engine.connect() as conn:
                result = conn.execution_options(stream_results=True).execute(text("""
                    SELECT
                        battle_time, game_mode, arena_id, arena_name,
                        winner_tag, winner_starting_trophies, winner_trophy_change,
                        winner_crowns, winner_deck, winner_deck_names,
                        winner_elixir_avg, winner_card_levels,
                        loser_tag, loser_starting_trophies, loser_trophy_change,
                        loser_crowns, loser_deck, loser_deck_names,
                        loser_elixir_avg, loser_card_levels
                    FROM battles
                    WHERE battle_time >= :start AND battle_time < :end
                    ORDER BY battle_time
                """), {"start": win_start, "end": win_end})
                with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9) as gz:
                    for row in result.yield_per(2000):
                        r = dict(row._mapping)
                        for k, v in r.items():
                            if isinstance(v, datetime):
                                r[k] = v.isoformat()
                        gz.write(json.dumps(r, ensure_ascii=False).encode() + b"\n")
                        row_count += 1

            if row_count == 0:
                continue  # janela vazia — sem arquivo

            gz_data = buf.getvalue()
            size_kb = len(gz_data) // 1024

            if size_kb > 95_000:
                log.error("[GitHub Archive] %s %s: %d KB — excede 95 MB, abortando dia", day_start, tag, size_kb)
                day_ok = False
                break

            path    = f"data/battles/{day_start.year}/{day_start.month:02d}/{day_start.day:02d}/battles_{day_start}_{tag}.ndjson.gz"
            message = f"archive: {day_start} {tag} ({row_count:,} batalhas, {size_kb} KB gz)"

            if not _push_to_github(repo, path, gz_data, token, message):
                log.error("[GitHub Archive] Upload falhou para %s — abortando dia", path)
                day_ok = False
                break

            day_count += row_count
            files.append({"path": path, "battles": row_count, "size_kb": size_kb})
            log.info("[GitHub Archive] %s %s: %d batalhas, %d KB gz", day_start, tag, row_count, size_kb)

        if not day_ok:
            failed_days += 1
            continue  # não deleta o dia se alguma janela falhou — fica para a próxima execução

        # Remove o dia do DB após todos os uploads OK.
        # Com tabela particionada: DROP TABLE (libera OS imediatamente, sem VACUUM).
        # Sem particionamento (legado): DELETE convencional.
        from app.partition_manager import is_partitioned, drop_partition
        with engine.begin() as conn:
            if is_partitioned(engine):
                drop_partition(conn, day_start)
                deleted = day_count
            else:
                deleted = conn.execute(text("""
                    DELETE FROM battles WHERE battle_time >= :start AND battle_time < :end
                """), {"start": day_start, "end": day_end}).rowcount

        total_archived += day_count
        total_deleted  += deleted
        log.info("[GitHub Archive] %s: %d batalhas arquivadas, %d removidas do DB", day_start, day_count, deleted)

    log.info(
        "[GitHub Archive] Concluído: %d arquivos, %d batalhas arquivadas, %d deletadas, %d dias com falha",
        len(files), total_archived, total_deleted, failed_days,
    )
    return {
        "archived_days":    len({f["path"].rsplit("/", 1)[0] for f in files}),
        "failed_days":      failed_days,
        "archived_battles": total_archived,
        "deleted_battles":  total_deleted,
        "files":            files,
    }
