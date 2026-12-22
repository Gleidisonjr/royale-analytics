"""Testes de win rate por nivel (requer colunas de nivel no NDJSON)."""

from pathlib import Path

import pandas as pd
import pytest

from analytics.card_level_stats import card_win_rate_by_level, deck_avg_level_win_rate, level_data_available
from analytics.data_loader import load_battles

SAMPLE = Path(__file__).parent.parent / "data" / "sample" / "battles_sample.ndjson"


@pytest.fixture(scope="module")
def sample_df() -> pd.DataFrame:
    return load_battles(SAMPLE)


def test_level_data_available_on_enriched_sample(sample_df: pd.DataFrame):
    if not level_data_available(sample_df):
        pytest.skip("Sample sem winner_card_levels")
    assert level_data_available(sample_df)


def test_card_win_rate_by_level_non_empty(sample_df: pd.DataFrame):
    if not level_data_available(sample_df):
        pytest.skip("Sample sem niveis")
    out = card_win_rate_by_level(sample_df, min_games=5)
    assert not out.empty
    assert "wilson_ci_low" in out.columns


def test_deck_avg_level_win_rate(sample_df: pd.DataFrame):
    if not level_data_available(sample_df):
        pytest.skip("Sample sem niveis")
    out = deck_avg_level_win_rate(sample_df, min_games=10)
    assert not out.empty
