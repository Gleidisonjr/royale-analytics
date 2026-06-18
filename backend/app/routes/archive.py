import os
import logging
from functools import lru_cache
from time import time

import httpx
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/archive", tags=["archive"])
log = logging.getLogger(__name__)

_GITHUB_API = "https://api.github.com"

# Simple TTL cache — refreshes every 30 minutes
_cache: dict = {"data": None, "ts": 0.0}
_CACHE_TTL = 30 * 60  # 30 min


def _gh_headers(token: str) -> dict:
    return {"Authorization": f"token {token}", "Accept": "application/vnd.github.v3+json"}


def _fetch_archive_tree() -> list[dict]:
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return []

    with httpx.Client(timeout=15) as client:
        resp = client.get(
            f"{_GITHUB_API}/repos/{repo}/git/trees/main",
            params={"recursive": "1"},
            headers=_gh_headers(token),
        )
    if resp.status_code != 200:
        log.warning("[archive] GitHub tree fetch failed: %s", resp.status_code)
        return []

    tree = resp.json().get("tree", [])
    # Filter to data/battles/ files only
    return [
        item for item in tree
        if item["type"] == "blob" and item["path"].startswith("data/battles/")
    ]


def _get_tree_cached() -> list[dict]:
    now = time()
    if _cache["data"] is None or (now - _cache["ts"]) > _CACHE_TTL:
        _cache["data"] = _fetch_archive_tree()
        _cache["ts"] = now
    return _cache["data"]


@router.get("/list")
def list_archive():
    """
    Lista arquivos arquivados no GitHub agrupados por ano/mês.
    Retorna estrutura de calendário para a UI de Season Archive.
    """
    token = os.getenv("GITHUB_TOKEN", "")
    repo  = os.getenv("GITHUB_ARCHIVE_REPO", "")
    if not token or not repo:
        return {"available": False, "reason": "GitHub não configurado", "months": []}

    files = _get_tree_cached()
    if not files:
        return {"available": True, "months": [], "total_files": 0}

    # Group by year-month
    months: dict[str, dict] = {}
    for f in files:
        # path: data/battles/2026/06/15/battles_2026-06-15_T00.ndjson.gz
        parts = f["path"].split("/")
        if len(parts) < 5:
            continue
        year, month, day = parts[2], parts[3], parts[4]
        key = f"{year}-{month}"
        if key not in months:
            months[key] = {"year": int(year), "month": int(month), "days": set(), "files": 0, "size_kb": 0}
        months[key]["days"].add(day)
        months[key]["files"] += 1
        months[key]["size_kb"] += round(f.get("size", 0) / 1024, 1)

    result = sorted([
        {
            "year": v["year"],
            "month": v["month"],
            "month_label": _month_label(v["year"], v["month"]),
            "days": sorted(v["days"]),
            "day_count": len(v["days"]),
            "file_count": v["files"],
            "size_mb": round(v["size_kb"] / 1024, 1),
            "repo_url": f"https://github.com/{repo}/tree/main/data/battles/{v['year']}/{v['month']:02d}",
        }
        for v in months.values()
    ], key=lambda x: (x["year"], x["month"]))

    return {
        "available": True,
        "repo": repo,
        "total_files": len(files),
        "total_months": len(result),
        "months": result,
    }


def _month_label(year: int, month: int) -> str:
    names = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
             "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
    return f"{names[month - 1]} {year}"
