"""Intervalos de confiança e utilitários estatísticos."""

from __future__ import annotations

import math


def wilson_ci(wins: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """
    Intervalo de confiança Wilson (score) para proporção binomial.
    Mais estável que Wald para taxas extremas ou n pequeno.
    """
    if n <= 0:
        return 0.0, 0.0
    p = wins / n
    z2 = z * z
    denom = 1 + z2 / n
    centre = p + z2 / (2 * n)
    margin = z * math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)
    low = (centre - margin) / denom
    high = (centre + margin) / denom
    return round(max(0.0, low), 4), round(min(1.0, high), 4)


def add_wilson_columns(df, wins_col: str = "wins", n_col: str = "games_played"):
    """Adiciona wilson_ci_low e wilson_ci_high in-place ao DataFrame."""
    cis = df.apply(
        lambda r: wilson_ci(int(r[wins_col]), int(r[n_col])),
        axis=1,
        result_type="expand",
    )
    df["wilson_ci_low"] = cis[0]
    df["wilson_ci_high"] = cis[1]
    return df
