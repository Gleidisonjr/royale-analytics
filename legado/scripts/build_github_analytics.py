#!/usr/bin/env python3
"""
Compila analytics do histórico completo no GitHub e publica de volta como JSON.

Uso: python scripts/build_github_analytics.py

Fluxo:
  1. Baixa todos os .ndjson.gz de data/battles/ no repo royale-analytics-data
  2. Monta um DataFrame pandas com o histórico completo
  3. Executa todas as funções de analytics
  4. Faz push dos resultados em data/analytics/ no mesmo repo

O Railway então lê esses JSONs leves no startup em vez de recomputar tudo do DB.
Rodar localmente sempre que quiser atualizar os analytics históricos.
"""

from __future__ import annotations

import base64
import gzip
import io
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests

PROJECT_ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "backend"))

from dotenv import load_dotenv

load_dotenv(PROJECT_ROOT / ".env")

GITHUB_TOKEN  = os.environ["GITHUB_TOKEN"]
GITHUB_REPO   = os.getenv("GITHUB_ARCHIVE_REPO", "Gleidisonjr/royale-analytics-data")
ANALYTICS_DIR = "data/analytics"

_HEADERS = {
    "Authorization": f"token {GITHUB_TOKEN}",
    "Accept": "application/vnd.github.v3+json",
}


# ── GitHub helpers ─────────────────────────────────────────────────────────────

def _list_archive_blobs() -> list[dict]:
    url = f"https://api.github.com/repos/{GITHUB_REPO}/git/trees/HEAD?recursive=1"
    resp = requests.get(url, headers=_HEADERS, timeout=30)
    resp.raise_for_status()
    return [
        b for b in resp.json()["tree"]
        if b["type"] == "blob"
        and b["path"].startswith("data/battles/")
        and b["path"].endswith(".ndjson.gz")
    ]


def _download_raw(path: str) -> bytes:
    url = f"https://raw.githubusercontent.com/{GITHUB_REPO}/main/{path}"
    resp = requests.get(url, headers=_HEADERS, timeout=60)
    resp.raise_for_status()
    return resp.content


def _push_file(path: str, content: str | bytes, commit_msg: str) -> None:
    if isinstance(content, str):
        content = content.encode("utf-8")
    url = f"https://api.github.com/repos/{GITHUB_REPO}/contents/{path}"
    payload: dict = {
        "message": commit_msg,
        "content": base64.b64encode(content).decode(),
    }
    existing = requests.get(url, headers=_HEADERS, timeout=10)
    if existing.status_code == 200:
        payload["sha"] = existing.json()["sha"]
    resp = requests.put(
        url,
        headers={**_HEADERS, "Content-Type": "application/json"},
        data=json.dumps(payload),
        timeout=30,
    )
    resp.raise_for_status()


# ── Carregamento do dataset ────────────────────────────────────────────────────

def load_all_battles() -> pd.DataFrame:
    from analytics.data_loader import _enrich  # type: ignore[attr-defined]

    blobs = sorted(_list_archive_blobs(), key=lambda b: b["path"])
    print(f"Encontrados {len(blobs)} arquivos de batalhas no GitHub")

    all_records: list[dict] = []
    for i, blob in enumerate(blobs, 1):
        if i == 1 or i % 50 == 0 or i == len(blobs):
            print(f"  [{i:3}/{len(blobs)}] {blob['path']}")
        try:
            raw = _download_raw(blob["path"])
            with gzip.GzipFile(fileobj=io.BytesIO(raw)) as gz:
                for line in gz:
                    line = line.strip()
                    if line:
                        all_records.append(json.loads(line))
        except Exception as exc:
            print(f"  AVISO: falha em {blob['path']}: {exc}")

    print(f"\nTotal de registros: {len(all_records):,}")
    df = pd.DataFrame(all_records)
    if df.empty:
        raise RuntimeError("Nenhum registro encontrado no GitHub archive.")

    # Archive armazena battle_time como ISO ("2026-04-01T00:15:00").
    # _enrich espera o formato da API Clash Royale ("%Y%m%dT%H%M%S.%fZ"),
    # então fazemos o parse aqui para que _enrich pule a conversão.
    if "battle_time" in df.columns:
        df["battle_time"] = pd.to_datetime(df["battle_time"], errors="coerce")

    return _enrich(df)


# ── Analytics ─────────────────────────────────────────────────────────────────

def build_analytics(df: pd.DataFrame) -> tuple[dict, int, dict]:
    from analytics.card_level_stats import level_data_available
    from analytics.card_stats import (
        card_win_rate_by_arena,
        card_win_rate_by_trophy,
        card_win_rate_overall,
        usage_vs_winrate,
    )
    from analytics.data_loader import load_cards_ref
    from analytics.data_quality import run_full_audit
    from analytics.deck_stats import (
        card_synergies,
        crown_distribution,
        deck_win_rates,
        elixir_win_rate,
    )

    print("Auditando qualidade dos dados...")
    df = run_full_audit(df)
    n = len(df)
    print(f"Batalhas pós-auditoria: {n:,}")

    levels_avail = level_data_available(df)
    cards_ref    = load_cards_ref()

    results: dict[str, pd.DataFrame | dict] = {}

    steps = [
        ("card_stats",           lambda: card_win_rate_overall(df)),
        ("card_stats_by_arena",  lambda: card_win_rate_by_arena(df)),
        ("card_stats_by_trophy", lambda: card_win_rate_by_trophy(df)),
        ("meta_scatter",         lambda: usage_vs_winrate(df, min_games=200)),
        ("top_decks",            lambda: deck_win_rates(df, min_games=5)),
        ("synergies",            lambda: card_synergies(df, min_games=100)),
        ("crown_dist",           lambda: crown_distribution(df)),
        ("elixir_eff",           lambda: elixir_win_rate(df)),
    ]

    for key, fn in steps:
        print(f"  Computando {key}...")
        results[key] = fn()

    if levels_avail:
        from analytics.card_level_stats import card_win_rate_by_level, deck_avg_level_win_rate
        results["card_stats_by_level"] = card_win_rate_by_level(df, min_games=30)
        results["deck_level_wr"]       = deck_avg_level_win_rate(df, min_games=50)
        print("  Computando card_stats_by_level + deck_level_wr...")

    print("  Computando matchup matrix (pode demorar alguns minutos)...")
    try:
        from analytics.card_matchup import card_matchup_stats_optimized
        results["matchup_matrix"] = card_matchup_stats_optimized(df, min_encounters=100)
        print(f"  ✓ matchup_matrix — {len(results['matchup_matrix'])} pares")
    except Exception as exc:
        print(f"  AVISO: matchup falhou: {exc}")

    summary = {
        "total_battles":     n,
        "period_start":      str(df["battle_time"].min().date()),
        "period_end":        str(df["battle_time"].max().date()),
        "total_cards":       len(cards_ref),
        "total_arenas":      int(df["arena_name"].nunique()),
        "avg_elixir_winner": round(float(df["winner_elixir_avg"].mean()), 3),
        "avg_elixir_loser":  round(float(df["loser_elixir_avg"].mean()), 3),
        "levels_available":  levels_avail,
        "trophy_ranges":     df["trophy_range"].value_counts().sort_index().apply(int).to_dict(),
    }
    results["summary"] = summary
    return results, n, summary


# ── Publicação ─────────────────────────────────────────────────────────────────

def push_analytics(results: dict, n: int, summary: dict) -> None:
    computed_at = datetime.now(timezone.utc).isoformat()
    commit_msg  = f"analytics: {n:,} batalhas · {summary['period_start']} → {summary['period_end']}"

    meta = {
        "computed_at":   computed_at,
        "total_battles": n,
        "period_start":  summary["period_start"],
        "period_end":    summary["period_end"],
    }

    total = len([k for k in results if k != "summary"]) + 2
    print(f"\nPublicando {total} arquivos em data/analytics/ ...")

    _push_file(f"{ANALYTICS_DIR}/meta.json",
               json.dumps(meta, indent=2, ensure_ascii=False), commit_msg)
    _push_file(f"{ANALYTICS_DIR}/summary.json",
               json.dumps(summary, indent=2, ensure_ascii=False, default=str), commit_msg)
    print("  ✓ meta.json + summary.json")

    for key, value in results.items():
        if key == "summary":
            continue
        if isinstance(value, pd.DataFrame):
            if value.empty:
                print(f"  - {key} (vazio, pulado)")
                continue
            content = value.to_json(orient="records", force_ascii=False)
            rows    = len(value)
        else:
            content = json.dumps(value, ensure_ascii=False, default=str)
            rows    = "—"
        _push_file(f"{ANALYTICS_DIR}/{key}.json", content, commit_msg)
        print(f"  ✓ {key}.json ({rows} linhas)")


# ── Entrypoint ─────────────────────────────────────────────────────────────────

def main() -> None:
    print("=" * 55)
    print("  Royale Analytics — Build GitHub Analytics")
    print("=" * 55)
    print()

    df              = load_all_battles()
    results, n, summary = build_analytics(df)
    push_analytics(results, n, summary)

    print()
    print("=" * 55)
    print(f"  Concluído! {n:,} batalhas analisadas.")
    print(f"  Período: {summary['period_start']} → {summary['period_end']}")
    print()
    print("  Railway vai usar esses analytics na próxima carga de")
    print("  cache (reinicie o serviço para aplicar agora).")
    print("=" * 55)


if __name__ == "__main__":
    main()
