import pandas as pd

from analytics.stats_utils import add_wilson_columns, wilson_ci


def test_wilson_ci_bounds():
    low, high = wilson_ci(500, 1000)
    assert 0 <= low < high <= 1


def test_wilson_zero_games():
    low, high = wilson_ci(0, 0)
    assert low == 0 and high == 0


def test_add_wilson_columns():
    df = pd.DataFrame({"wins": [50, 200], "games_played": [100, 400]})
    add_wilson_columns(df)
    assert "wilson_ci_low" in df.columns
    wr = df.loc[0, "wins"] / df.loc[0, "games_played"]
    assert df.loc[0, "wilson_ci_low"] <= wr <= df.loc[0, "wilson_ci_high"]
