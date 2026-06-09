"""
GitHub Archive — arquiva batalhas antigas em um repositório GitHub e as remove do banco.

Variáveis de ambiente necessárias:
  GITHUB_TOKEN          — Personal Access Token com escopo contents:write
  GITHUB_ARCHIVE_REPO   — ex: "gleidsonjunior/royale-analytics-data"

Opcionais:
  DB_SIZE_LIMIT_MB      — tamanho total do banco em MB (padrão: 512 para Railway free)
  ARCHIVE_THRESHOLD_PCT — % de uso para disparar archive automático (padrão: 80)
"""
from __future__ import annotations

import base64
import gzip
import json
import logging
import os
from datetime import date, datetime, timedelta

import httpx
from sqlalchemy import text

log = logging.getLogger(__name__)

_GITHUB_API = "https://api.github.com"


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

        limit_mb = _env_int("DB_SIZE_LIMIT_MB", 5120)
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


def _push_to_github(repo: str, path: str, data: bytes, token: str, message: str) -> bool:
    """Cria ou atualiza um arquivo no GitHub via Contents API (limite: ~50MB por arquivo)."""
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
            timeout=120.0,
        )
        if r.status_code not in (200, 201):
            log.error("[GitHub Archive] PUT %s → %s: %s", path, r.status_code, r.text[:300])
            return False
        log.info("[GitHub Archive] %s enviado com sucesso (%d KB)", path, len(data) // 1024)
        return True
    except Exception as exc:
        log.error("[GitHub Archive] PUT %s → %s", path, exc)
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
    Exporta para GitHub todas as batalhas anteriores a `before_date` (agrupadas por semana ISO)
    e as deleta do banco após upload bem-sucedido.

    Usa chunking semanal para manter os arquivos < 25 MB comprimidos.
    Só arquiva semanas COMPLETAS (week_end <= before_date) para evitar dados parciais.

    Retorna estatísticas do processo.
    """
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {
            "skipped": True,
            "reason": "GITHUB_TOKEN ou GITHUB_ARCHIVE_REPO não configurados",
        }

    log.info("[GitHub Archive] Iniciando para batalhas < %s em %s", before_date, repo)

    # Garante que o repo tem ao menos um commit antes de tentar fazer uploads
    if not _ensure_repo_initialized(repo, token):
        return {"error": "Não foi possível inicializar o repositório GitHub"}

    with engine.connect() as conn:
        weeks = conn.execute(text("""
            SELECT DISTINCT
                EXTRACT(ISOYEAR FROM battle_time)::int AS iso_year,
                EXTRACT(WEEK    FROM battle_time)::int AS iso_week
            FROM battles
            WHERE battle_time < :cutoff
            ORDER BY iso_year, iso_week
        """), {"cutoff": before_date}).mappings().fetchall()

    if not weeks:
        log.info("[GitHub Archive] Nenhuma batalha a arquivar")
        return {"archived_weeks": 0, "archived_battles": 0, "deleted_battles": 0, "files": []}

    total_archived = 0
    total_deleted  = 0
    files: list[dict] = []

    for w in weeks:
        iso_year, iso_week = w["iso_year"], w["iso_week"]
        week_start = date.fromisocalendar(iso_year, iso_week, 1)  # segunda-feira
        week_end   = week_start + timedelta(days=7)

        # Não arquiva semana parcial
        if week_end > before_date:
            continue

        with engine.connect() as conn:
            rows = conn.execute(text("""
                SELECT
                    battle_time, battle_type, game_mode,
                    winner_tag, winner_name, winner_starting_trophies,
                    winner_deck, winner_deck_names, winner_elixir_avg, winner_crowns,
                    loser_tag, loser_name, loser_starting_trophies,
                    loser_deck, loser_deck_names, loser_elixir_avg, loser_crowns,
                    arena_id, arena_name
                FROM battles
                WHERE battle_time >= :start AND battle_time < :end
                ORDER BY battle_time
            """), {"start": week_start, "end": week_end}).fetchall()

        if not rows:
            continue

        gz_data = _rows_to_ndjson_gz(rows)
        path    = f"data/battles/{iso_year}/week{iso_week:02d}/battles_{iso_year}_W{iso_week:02d}.ndjson.gz"
        message = f"archive: {iso_year}-W{iso_week:02d} ({len(rows):,} batalhas, {len(gz_data)//1024} KB gz)"

        if not _push_to_github(repo, path, gz_data, token, message):
            log.error("[GitHub Archive] Falha no upload de %s — semana pulada", path)
            continue

        with engine.begin() as conn:
            deleted = conn.execute(text("""
                DELETE FROM battles WHERE battle_time >= :start AND battle_time < :end
            """), {"start": week_start, "end": week_end}).rowcount

        total_archived += len(rows)
        total_deleted  += deleted
        files.append({
            "path":     path,
            "battles":  len(rows),
            "size_kb":  len(gz_data) // 1024,
        })
        log.info(
            "[GitHub Archive] %s: %d arquivadas, %d deletadas",
            path, len(rows), deleted,
        )

    log.info(
        "[GitHub Archive] Concluído: %d semanas, %d batalhas arquivadas, %d deletadas",
        len(files), total_archived, total_deleted,
    )
    return {
        "archived_weeks":   len(files),
        "archived_battles": total_archived,
        "deleted_battles":  total_deleted,
        "files":            files,
    }
