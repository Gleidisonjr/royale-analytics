"""
Cache de dados analíticos computados na inicialização do servidor.
Evita recomputar a cada request — os dados são atualizados pelo crawler,
não em tempo real, então um cache em memória é suficiente.
"""

from __future__ import annotations

import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent.parent / ".env")

import pandas as pd

from analytics.data_loader import load_battles, load_cards_ref
from analytics.card_stats import (
    card_win_rate_overall,
    card_win_rate_by_arena,
    card_win_rate_by_trophy,
    usage_vs_winrate,
)
from analytics.deck_stats import (
    deck_win_rates,
    card_synergies,
    crown_distribution,
    elixir_win_rate,
)
from analytics.data_quality import run_full_audit
from analytics.card_level_stats import (
    card_win_rate_by_level,
    deck_avg_level_win_rate,
    level_data_available,
)


class AppCache:
    df: pd.DataFrame
    cards_ref: dict
    card_stats: pd.DataFrame
    card_stats_by_arena: pd.DataFrame
    card_stats_by_trophy: pd.DataFrame
    meta_scatter: pd.DataFrame
    top_decks: pd.DataFrame
    synergies: pd.DataFrame
    crown_dist: pd.DataFrame
    elixir_eff: pd.DataFrame
    card_stats_by_level: pd.DataFrame
    deck_level_wr: pd.DataFrame
    levels_available: bool
    summary: dict
    matchup_stats: pd.DataFrame | None
    matchup_ready: bool

    def __init__(self):
        self.matchup_stats = None
        self.matchup_ready = False

    def load(self) -> None:
        print("Carregando e validando dataset...")
        raw = load_battles()
        self.df = run_full_audit(raw)
        self.cards_ref = load_cards_ref()

        print("Computando analytics...")
        self.card_stats           = card_win_rate_overall(self.df)
        self.card_stats_by_arena  = card_win_rate_by_arena(self.df)
        self.card_stats_by_trophy = card_win_rate_by_trophy(self.df)
        self.meta_scatter         = usage_vs_winrate(self.df, min_games=200)
        self.top_decks            = deck_win_rates(self.df, min_games=5)
        self.synergies            = card_synergies(self.df, min_games=100)
        self.crown_dist           = crown_distribution(self.df)
        self.elixir_eff           = elixir_win_rate(self.df)
        self.levels_available     = level_data_available(self.df)
        self.card_stats_by_level  = card_win_rate_by_level(self.df, min_games=30) if self.levels_available else pd.DataFrame()
        self.deck_level_wr        = deck_avg_level_win_rate(self.df, min_games=50) if self.levels_available else pd.DataFrame()

        self.summary = {
            "total_battles": len(self.df),
            "period_start":  str(self.df["battle_time"].min().date()),
            "period_end":    str(self.df["battle_time"].max().date()),
            "total_cards":   len(self.cards_ref),
            "total_arenas":  int(self.df["arena_name"].nunique()),
            "avg_elixir_winner": round(float(self.df["winner_elixir_avg"].mean()), 3),
            "avg_elixir_loser":  round(float(self.df["loser_elixir_avg"].mean()), 3),
            "levels_available": self.levels_available,
            "trophy_ranges": (
                self.df["trophy_range"]
                .value_counts()
                .sort_index()
                .apply(int)
                .to_dict()
            ),
        }
        print(f"Cache pronto — {len(self.df):,} batalhas carregadas.")

        self.matchup_ready = False
        t = threading.Thread(target=self._compute_matchup, daemon=True)
        t.start()

    def _compute_matchup(self) -> None:
        print("Computando matchup stats em background...")
        from analytics.card_matchup import card_matchup_stats_optimized
        self.matchup_stats = card_matchup_stats_optimized(self.df, min_encounters=100)
        self.matchup_ready = True
        print(f"Matchup stats prontos — {len(self.matchup_stats):,} pares.")


cache = AppCache()
