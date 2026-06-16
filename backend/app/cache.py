"""
Cache de dados analíticos computados na inicialização do servidor.
Com PostgreSQL configurado: calcula analytics direto no banco (SQL path),
sem carregar batalhas em memória — suporta dataset ilimitado.
Sem PostgreSQL: fallback para NDJSON + Pandas.
"""

from __future__ import annotations

import json
import logging
import sys
import threading
from datetime import datetime, timedelta
from pathlib import Path

logger = logging.getLogger(__name__)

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
    card_collection_distribution,
)

# Máximo de tempo que o cache do banco é considerado fresco
_CACHE_TTL = timedelta(hours=2)


def _db_cache_available() -> bool:
    try:
        from db.database import is_db_available
        return is_db_available()
    except Exception:
        return False


def _save_to_db(key: str, df: pd.DataFrame, battles_count: int) -> None:
    """Serializa um DataFrame e salva no analytics_cache."""
    try:
        from db.database import engine
        from db.models import AnalyticsCache
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        data = json.loads(df.to_json(orient="records"))
        stmt = pg_insert(AnalyticsCache.__table__).values(
            key=key,
            data=data,
            computed_at=datetime.utcnow(),
            battles_count=battles_count,
        ).on_conflict_do_update(
            index_elements=["key"],
            set_={"data": data, "computed_at": datetime.utcnow(), "battles_count": battles_count},
        )
        with engine.begin() as conn:
            conn.execute(stmt)
    except Exception as e:
        import traceback as _tb
        logger.warning("Falha ao salvar '%s' no banco: %r\n%s", key, e, _tb.format_exc())


def _load_from_db(key: str, current_battles: int) -> pd.DataFrame | None:
    """Carrega do banco se cache estiver fresco (TTL + battles_count similar)."""
    try:
        from db.database import engine
        from db.models import AnalyticsCache
        from sqlalchemy import select

        with engine.connect() as conn:
            row = conn.execute(
                select(AnalyticsCache).where(AnalyticsCache.key == key)
            ).first()

        if row is None:
            return None

        age = datetime.utcnow() - row.computed_at
        if age > _CACHE_TTL:
            return None

        # Recomputa se battle count cresceu mais de 5%
        if row.battles_count > 0 and abs(current_battles - row.battles_count) / row.battles_count > 0.05:
            return None

        return pd.DataFrame(row.data)
    except Exception:
        return None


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
    card_collection_dist: pd.DataFrame
    collection_dist_available: bool
    summary: dict
    matchup_stats: pd.DataFrame | None
    matchup_ready: bool

    def __init__(self):
        empty = pd.DataFrame()
        self.df                       = empty
        self.cards_ref                = {}
        self.card_stats               = empty
        self.card_stats_by_arena      = empty
        self.card_stats_by_trophy     = empty
        self.meta_scatter             = empty
        self.top_decks                = empty
        self.synergies                = empty
        self.crown_dist               = empty
        self.elixir_eff               = empty
        self.card_stats_by_level      = empty
        self.deck_level_wr            = empty
        self.levels_available         = False
        self.card_collection_dist     = empty
        self.collection_dist_available = False
        self.summary                  = {
                    "total_battles": 0,
                    "period_start": None,
                    "period_end": None,
                    "total_cards": 0,
                    "total_arenas": 0,
                    "avg_elixir_winner": 0.0,
                    "avg_elixir_loser": 0.0,
                    "levels_available": False,
                    "trophy_ranges": {},
                }
        self.matchup_stats            = None
        self.matchup_ready            = False
        self._lock                    = threading.RLock()

    def load(self) -> None:
        logger.info("Carregando e validando dataset...")
        self.cards_ref = load_cards_ref()
        if _db_cache_available():
            self._load_from_sql()
        else:
            self._load_from_pandas()

    # ── SQL path (PostgreSQL disponível) ──────────────────────────────────────

    def _load_from_sql(self) -> None:
        from analytics.sql_analytics import (
            get_battle_count, summary_stats,
            card_win_rate_overall_sql, card_win_rate_by_arena_sql,
            card_win_rate_by_trophy_sql, usage_vs_winrate_sql,
            crown_distribution_sql, elixir_win_rate_sql,
            deck_win_rates_sql, card_synergies_sql,
            level_data_available_sql, card_win_rate_by_level_sql,
            deck_avg_level_win_rate_sql,
        )

        n = get_battle_count()
        self.df = pd.DataFrame()  # não usado no SQL path

        if n == 0:
            logger.warning("Banco sem batalhas — analytics pulado. Aguardando coleta inicial.")
            self.summary = {
                    "total_battles": 0,
                    "period_start": None,
                    "period_end": None,
                    "total_cards": 0,
                    "total_arenas": 0,
                    "avg_elixir_winner": 0.0,
                    "avg_elixir_loser": 0.0,
                    "levels_available": False,
                    "trophy_ranges": {},
                }
            return

        logger.info("Computando analytics via SQL (%d batalhas)...", n)
        use_db = True

        self.card_stats           = self._cached("card_stats",           card_win_rate_overall_sql,                         n, use_db)
        self.card_stats_by_arena  = self._cached("card_stats_by_arena",  card_win_rate_by_arena_sql,                        n, use_db)
        self.card_stats_by_trophy = self._cached("card_stats_by_trophy", card_win_rate_by_trophy_sql,                       n, use_db)
        self.meta_scatter         = self._cached("meta_scatter",         lambda: usage_vs_winrate_sql(min_games=200),       n, use_db)
        self.top_decks            = self._cached("top_decks",            lambda: deck_win_rates_sql(min_games=5),           n, use_db)
        self.synergies            = self._cached("synergies",            lambda: card_synergies_sql(min_games=100),         n, use_db)
        self.crown_dist           = self._cached("crown_dist",           crown_distribution_sql,                            n, use_db)
        self.elixir_eff           = self._cached("elixir_eff",           elixir_win_rate_sql,                               n, use_db)
        self.levels_available     = level_data_available_sql()
        self.card_stats_by_level  = self._cached("card_stats_by_level",  lambda: card_win_rate_by_level_sql(min_games=30),  n, use_db) if self.levels_available else pd.DataFrame()
        self.deck_level_wr        = self._cached("deck_level_wr",        lambda: deck_avg_level_win_rate_sql(min_games=50), n, use_db) if self.levels_available else pd.DataFrame()
        self.card_collection_dist      = self._cached("card_collection_dist", card_collection_distribution, n, use_db)
        self.collection_dist_available = not self.card_collection_dist.empty

        # Enriquece card_name a partir de cards_ref (SQL retorna string vazia)
        for attr in ("card_stats", "card_stats_by_arena", "card_stats_by_trophy",
                     "meta_scatter", "card_stats_by_level"):
            df = getattr(self, attr)
            if not df.empty and "card_id" in df.columns and "card_name" in df.columns:
                df["card_name"] = df["card_id"].map(
                    lambda cid: self.cards_ref.get(str(cid), {}).get("name", cid)
                )

        self.summary = summary_stats(
            total_cards=len(self.cards_ref),
            levels_available=self.levels_available,
        )
        self._loaded = True
        logger.info("Cache SQL pronto — %d batalhas.", n)

        self.matchup_ready = False
        t = threading.Thread(target=self._compute_matchup_sql, daemon=True)
        t.start()

    def _compute_matchup_sql(self) -> None:
        logger.info("Computando matchup stats via SQL em background...")
        from analytics.sql_analytics import card_matchup_stats_sql, get_battle_count

        n = get_battle_count()
        cached = _load_from_db("matchup_matrix", n)
        if cached is not None and not cached.empty:
            self.matchup_stats = cached
            self.matchup_ready = True
            logger.info("Matchup carregado do banco — %d pares.", len(self.matchup_stats))
            return

        self.matchup_stats = card_matchup_stats_sql(min_encounters=100)
        self.matchup_ready = True
        logger.info("Matchup SQL pronto — %d pares.", len(self.matchup_stats))
        _save_to_db("matchup_matrix", self.matchup_stats, n)

    # ── Pandas path (fallback NDJSON) ─────────────────────────────────────────

    def _load_from_pandas(self) -> None:
        raw = load_battles()
        self.df = run_full_audit(raw)
        n = len(self.df)
        use_db = False

        if n == 0:
            logger.warning("Banco sem batalhas — analytics pulado. Aguardando coleta inicial.")
            self.summary = {
                    "total_battles": 0,
                    "period_start": None,
                    "period_end": None,
                    "total_cards": 0,
                    "total_arenas": 0,
                    "avg_elixir_winner": 0.0,
                    "avg_elixir_loser": 0.0,
                    "levels_available": False,
                    "trophy_ranges": {},
                }
            return

        logger.info("Computando analytics via Pandas (%d batalhas)...", n)
        self.card_stats           = self._cached("card_stats",           lambda: card_win_rate_overall(self.df),                    n, use_db)
        self.card_stats_by_arena  = self._cached("card_stats_by_arena",  lambda: card_win_rate_by_arena(self.df),                   n, use_db)
        self.card_stats_by_trophy = self._cached("card_stats_by_trophy", lambda: card_win_rate_by_trophy(self.df),                  n, use_db)
        self.meta_scatter         = self._cached("meta_scatter",         lambda: usage_vs_winrate(self.df, min_games=200),          n, use_db)
        self.top_decks            = self._cached("top_decks",            lambda: deck_win_rates(self.df, min_games=5),              n, use_db)
        self.synergies            = self._cached("synergies",            lambda: card_synergies(self.df, min_games=100),            n, use_db)
        self.crown_dist           = self._cached("crown_dist",           lambda: crown_distribution(self.df),                      n, use_db)
        self.elixir_eff           = self._cached("elixir_eff",           lambda: elixir_win_rate(self.df),                         n, use_db)
        self.levels_available     = level_data_available(self.df)
        self.card_stats_by_level  = self._cached("card_stats_by_level",  lambda: card_win_rate_by_level(self.df, min_games=30),     n, use_db) if self.levels_available else pd.DataFrame()
        self.deck_level_wr        = self._cached("deck_level_wr",        lambda: deck_avg_level_win_rate(self.df, min_games=50),    n, use_db) if self.levels_available else pd.DataFrame()
        self.card_collection_dist      = self._cached("card_collection_dist", card_collection_distribution, n, use_db)
        self.collection_dist_available = not self.card_collection_dist.empty

        self.summary = {
            "total_battles":      n,
            "period_start":       str(self.df["battle_time"].min().date()),
            "period_end":         str(self.df["battle_time"].max().date()),
            "total_cards":        len(self.cards_ref),
            "total_arenas":       int(self.df["arena_name"].nunique()),
            "avg_elixir_winner":  round(float(self.df["winner_elixir_avg"].mean()), 3),
            "avg_elixir_loser":   round(float(self.df["loser_elixir_avg"].mean()), 3),
            "levels_available":   self.levels_available,
            "trophy_ranges":      (
                self.df["trophy_range"].value_counts().sort_index().apply(int).to_dict()
            ),
        }
        self._loaded = True
        logger.info("Cache Pandas pronto — %d batalhas carregadas.", n)

        self.matchup_ready = False
        t = threading.Thread(target=self._compute_matchup, daemon=True)
        t.start()

    # ── Shared helpers ────────────────────────────────────────────────────────

    def _cached(self, key: str, compute_fn, battles_count: int, use_db: bool) -> pd.DataFrame:
        """Tenta carregar do DB; se não disponível/fresco, computa e salva."""
        if use_db:
            cached = _load_from_db(key, battles_count)
            if cached is not None and not cached.empty:
                logger.info("  [%s] carregado do banco", key)
                return cached

        result = compute_fn()

        if use_db and result is not None and not result.empty:
            _save_to_db(key, result, battles_count)

        return result if result is not None else pd.DataFrame()

    def _compute_matchup(self) -> None:
        logger.info("Computando matchup stats em background...")
        use_db = _db_cache_available()
        n = len(self.df)

        if use_db:
            cached = _load_from_db("matchup_matrix", n)
            if cached is not None and not cached.empty:
                self.matchup_stats = cached
                self.matchup_ready = True
                logger.info("Matchup carregado do banco — %d pares.", len(self.matchup_stats))
                return

        from analytics.card_matchup import card_matchup_stats_optimized
        self.matchup_stats = card_matchup_stats_optimized(self.df, min_encounters=100)
        self.matchup_ready = True
        logger.info("Matchup stats prontos — %d pares.", len(self.matchup_stats))

        if use_db:
            _save_to_db("matchup_matrix", self.matchup_stats, n)


cache = AppCache()
