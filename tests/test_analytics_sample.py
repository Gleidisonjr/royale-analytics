"""Testes de analytics com amostra versionada (sem dataset completo)."""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest

from analytics.card_stats import card_win_rate_overall
from analytics.data_loader import SAMPLE_BATTLES, load_battles, load_cards_ref, resolve_battles_path
from analytics.deck_stats import crown_distribution

SAMPLE = Path(__file__).parent.parent / "data" / "sample" / "battles_sample.ndjson"


@pytest.fixture(scope="module")
def sample_df() -> pd.DataFrame:
    assert SAMPLE.exists(), "data/sample/battles_sample.ndjson ausente"
    return load_battles(SAMPLE)


def test_sample_file_exists():
    assert SAMPLE.exists()
    assert SAMPLE.stat().st_size > 1000


def test_resolve_battles_path_prefers_sample_when_raw_missing(monkeypatch, tmp_path):
    monkeypatch.delenv("ROYALE_BATTLES_PATH", raising=False)
    monkeypatch.delenv("BATTLES_NDJSON", raising=False)
    missing_raw = tmp_path / "missing.ndjson"
    monkeypatch.setattr(
        "analytics.data_loader.RAW_BATTLES",
        missing_raw,
    )
    monkeypatch.setattr(
        "analytics.data_loader.SAMPLE_BATTLES",
        SAMPLE,
    )
    assert resolve_battles_path() == SAMPLE


def test_load_battles_row_count(sample_df: pd.DataFrame):
    assert len(sample_df) >= 100


def test_load_battles_columns(sample_df: pd.DataFrame):
    required = {
        "battle_time", "arena_name", "winner_deck", "loser_deck",
        "winner_elixir_avg", "loser_elixir_avg", "trophy_range",
    }
    assert required.issubset(sample_df.columns)


def test_card_win_rate_bounds(sample_df: pd.DataFrame):
    stats = card_win_rate_overall(sample_df)
    assert not stats.empty
    assert stats["win_rate"].between(0, 1).all()
    assert (stats["games_played"] >= 8).any()


def test_crown_distribution_sums_to_one(sample_df: pd.DataFrame):
    dist = crown_distribution(sample_df)
    assert abs(dist["pct"].sum() - 1.0) < 0.01


def test_cards_ref_loaded():
    ref = load_cards_ref()
    assert len(ref) > 100


def test_sample_has_card_levels_when_enriched(sample_df: pd.DataFrame):
    if "winner_card_levels" not in sample_df.columns:
        return
    assert sample_df["winner_card_levels"].notna().any()
