"""
Cache de dados analíticos computados na inicialização do servidor.
Com PostgreSQL configurado: calcula analytics direto no banco (SQL path),
sem carregar batalhas em memória — suporta dataset ilimitado.
Sem PostgreSQL: fallback para NDJSON + Pandas.

Concorrência: todos os dados vivem num `CacheSnapshot` imutável (frozen
dataclass). O reload monta um snapshot completo em variáveis locais e o
publica numa única atribuição atômica — requests nunca veem estado misto
entre snapshot antigo e novo, e as leituras não pagam custo de lock.
O lock (`_publish_lock`) só é usado na escrita, para que a thread de
matchup em background não perca atualização ao fazer o replace.
"""

from __future__ import annotations

import json
import logging
import sys
import threading
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from pathlib import Path

logger = logging.getLogger(__name__)

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent.parent.parent / ".env")

import pandas as pd

from analytics.card_level_stats import (
    card_collection_distribution,
    card_win_rate_by_level,
    deck_avg_level_win_rate,
    level_data_available,
)
from analytics.card_stats import (
    card_win_rate_by_arena,
    card_win_rate_by_trophy,
    card_win_rate_overall,
    usage_vs_winrate,
)
from analytics.data_loader import load_battles, load_cards_ref
from analytics.data_quality import run_full_audit
from analytics.deck_stats import (
    card_synergies,
    crown_distribution,
    deck_win_rates,
    elixir_win_rate,
)

# Máximo de tempo que o cache do banco é considerado fresco
_CACHE_TTL = timedelta(hours=2)

_EMPTY_SUMMARY: dict = {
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


def _db_cache_available() -> bool:
    try:
        from db.database import is_db_available
        return is_db_available()
    except Exception:
        return False


def _save_to_db(key: str, df: pd.DataFrame, battles_count: int) -> None:
    """Serializa um DataFrame e salva no analytics_cache."""
    try:
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        from db.database import engine
        from db.models import AnalyticsCache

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
        from sqlalchemy import select

        from db.database import engine
        from db.models import AnalyticsCache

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


def _cached(key: str, compute_fn, battles_count: int, use_db: bool) -> pd.DataFrame:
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


# ── Snapshot imutável ─────────────────────────────────────────────────────────

def _empty_df() -> pd.DataFrame:
    return pd.DataFrame()


@dataclass(frozen=True)
class CacheSnapshot:
    """
    Fotografia consistente de todos os dados analíticos.
    Imutável: um reload gera um snapshot novo em vez de mutar o atual.
    Os DataFrames não devem ser mutados pelos consumidores (use .copy()).
    """
    df: pd.DataFrame               = field(default_factory=_empty_df)
    cards_ref: dict                = field(default_factory=dict)
    card_stats: pd.DataFrame       = field(default_factory=_empty_df)
    card_stats_by_arena: pd.DataFrame  = field(default_factory=_empty_df)
    card_stats_by_trophy: pd.DataFrame = field(default_factory=_empty_df)
    meta_scatter: pd.DataFrame     = field(default_factory=_empty_df)
    top_decks: pd.DataFrame        = field(default_factory=_empty_df)
    synergies: pd.DataFrame        = field(default_factory=_empty_df)
    crown_dist: pd.DataFrame       = field(default_factory=_empty_df)
    elixir_eff: pd.DataFrame       = field(default_factory=_empty_df)
    card_stats_by_level: pd.DataFrame  = field(default_factory=_empty_df)
    deck_level_wr: pd.DataFrame    = field(default_factory=_empty_df)
    levels_available: bool         = False
    card_collection_dist: pd.DataFrame = field(default_factory=_empty_df)
    collection_dist_available: bool = False
    summary: dict                  = field(default_factory=lambda: dict(_EMPTY_SUMMARY))
    matchup_stats: pd.DataFrame | None = None
    matchup_ready: bool            = False
    loaded: bool                   = False
    loaded_at: datetime | None     = None


class AppCache:
    """
    Fachada pública do cache. Mantém a API de atributos usada pelas rotas
    (`cache.card_stats`, `cache.summary`, ...) via properties que delegam
    ao snapshot atual. Para leituras multi-atributo consistentes, use
    `snap = cache.snapshot` e leia tudo do mesmo objeto.
    """

    def __init__(self):
        self._snapshot: CacheSnapshot = CacheSnapshot()
        self._publish_lock = threading.Lock()

    # ── Publicação atômica ────────────────────────────────────────────────────

    @property
    def snapshot(self) -> CacheSnapshot:
        """Snapshot atual — leitura lock-free (atribuição de atributo é atômica no CPython)."""
        return self._snapshot

    def _publish(self, snap: CacheSnapshot) -> None:
        with self._publish_lock:
            self._snapshot = snap

    def _publish_matchup(self, matchup_stats: pd.DataFrame) -> None:
        """Anexa matchup ao snapshot vigente sem perder um reload concorrente."""
        with self._publish_lock:
            self._snapshot = replace(
                self._snapshot,
                matchup_stats=matchup_stats,
                matchup_ready=True,
            )

    # ── API de leitura (compatível com as rotas existentes) ───────────────────

    @property
    def df(self) -> pd.DataFrame: return self._snapshot.df

    @property
    def cards_ref(self) -> dict: return self._snapshot.cards_ref

    @property
    def card_stats(self) -> pd.DataFrame: return self._snapshot.card_stats

    @property
    def card_stats_by_arena(self) -> pd.DataFrame: return self._snapshot.card_stats_by_arena

    @property
    def card_stats_by_trophy(self) -> pd.DataFrame: return self._snapshot.card_stats_by_trophy

    @property
    def meta_scatter(self) -> pd.DataFrame: return self._snapshot.meta_scatter

    @property
    def top_decks(self) -> pd.DataFrame: return self._snapshot.top_decks

    @property
    def synergies(self) -> pd.DataFrame: return self._snapshot.synergies

    @property
    def crown_dist(self) -> pd.DataFrame: return self._snapshot.crown_dist

    @property
    def elixir_eff(self) -> pd.DataFrame: return self._snapshot.elixir_eff

    @property
    def card_stats_by_level(self) -> pd.DataFrame: return self._snapshot.card_stats_by_level

    @property
    def deck_level_wr(self) -> pd.DataFrame: return self._snapshot.deck_level_wr

    @property
    def levels_available(self) -> bool: return self._snapshot.levels_available

    @property
    def card_collection_dist(self) -> pd.DataFrame: return self._snapshot.card_collection_dist

    @property
    def collection_dist_available(self) -> bool: return self._snapshot.collection_dist_available

    @property
    def summary(self) -> dict: return self._snapshot.summary

    @property
    def matchup_stats(self) -> pd.DataFrame | None: return self._snapshot.matchup_stats

    @property
    def matchup_ready(self) -> bool: return self._snapshot.matchup_ready

    @property
    def loaded(self) -> bool: return self._snapshot.loaded

    @property
    def loaded_at(self) -> datetime | None: return self._snapshot.loaded_at

    # ── Carga ─────────────────────────────────────────────────────────────────

    def load(self) -> None:
        logger.info("Carregando e validando dataset...")
        cards_ref = load_cards_ref()

        # 1ª prioridade: analytics pré-computados no GitHub (cobre histórico completo)
        snap = self._try_build_from_github(cards_ref)
        if snap is not None:
            self._publish(snap)
            if snap.loaded and not snap.matchup_ready:
                use_sql = _db_cache_available()
                target  = self._compute_matchup_sql if use_sql else self._compute_matchup
                threading.Thread(target=target, args=(snap,), daemon=True).start()
            return

        # Fallback: computa do DB ou NDJSON local
        use_sql = _db_cache_available()
        snap = self._build_from_sql(cards_ref) if use_sql else self._build_from_pandas(cards_ref)

        self._publish(snap)

        # Matchup é pesado — computa em background e anexa ao snapshot depois.
        if snap.loaded:
            target = self._compute_matchup_sql if use_sql else self._compute_matchup
            threading.Thread(target=target, args=(snap,), daemon=True).start()

    # ── GitHub pre-computed path ──────────────────────────────────────────────

    def _try_build_from_github(self, cards_ref: dict) -> CacheSnapshot | None:
        """
        Tenta carregar analytics pré-computados do GitHub.
        Retorna None se indisponível, expirado ou em caso de erro.
        TTL controlado por GITHUB_ANALYTICS_TTL_HOURS (padrão 72h).
        """
        import os as _os

        import requests

        token = _os.getenv("GITHUB_TOKEN")
        repo  = _os.getenv("GITHUB_ARCHIVE_REPO", "Gleidisonjr/royale-analytics-data")
        if not token or not repo:
            return None

        ttl_hours = int(_os.getenv("GITHUB_ANALYTICS_TTL_HOURS", "72"))
        base      = f"https://raw.githubusercontent.com/{repo}/main/data/analytics"
        headers   = {"Authorization": f"token {token}"}

        try:
            # Verifica freshness pelo meta.json
            meta_resp = requests.get(f"{base}/meta.json", headers=headers, timeout=10)
            if meta_resp.status_code != 200:
                logger.info("GitHub analytics não encontrado (meta.json ausente), usando SQL.")
                return None

            meta       = meta_resp.json()
            raw_ts     = meta.get("computed_at", "")
            computed_at = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
            age         = datetime.now(computed_at.tzinfo) - computed_at

            if age.total_seconds() > ttl_hours * 3600:
                logger.info("GitHub analytics expirado (%s), usando SQL.", age)
                return None

            n = meta.get("total_battles", 0)
            logger.info(
                "Carregando analytics pré-computados do GitHub (%d batalhas, idade %s)...",
                n, age,
            )

            def fetch_df(name: str) -> pd.DataFrame:
                r = requests.get(f"{base}/{name}.json", headers=headers, timeout=30)
                if r.status_code != 200:
                    return pd.DataFrame()
                data = r.json()
                return pd.DataFrame(data) if isinstance(data, list) else pd.DataFrame()

            def enrich_card_names(df: pd.DataFrame) -> pd.DataFrame:
                if not df.empty and "card_id" in df.columns and "card_name" in df.columns:
                    df = df.copy()
                    df["card_name"] = df["card_id"].map(
                        lambda cid: cards_ref.get(str(cid), {}).get("name", str(cid))
                    )
                return df

            summary_resp = requests.get(f"{base}/summary.json", headers=headers, timeout=10)
            summary      = summary_resp.json() if summary_resp.status_code == 200 else dict(_EMPTY_SUMMARY)

            levels_avail = summary.get("levels_available", False)

            card_stats           = enrich_card_names(fetch_df("card_stats"))
            card_stats_by_arena  = enrich_card_names(fetch_df("card_stats_by_arena"))
            card_stats_by_trophy = enrich_card_names(fetch_df("card_stats_by_trophy"))
            meta_scatter         = enrich_card_names(fetch_df("meta_scatter"))
            top_decks            = fetch_df("top_decks")
            synergies            = fetch_df("synergies")
            crown_dist           = fetch_df("crown_dist")
            elixir_eff           = fetch_df("elixir_eff")
            card_stats_by_level  = enrich_card_names(fetch_df("card_stats_by_level")) if levels_avail else pd.DataFrame()
            deck_level_wr        = fetch_df("deck_level_wr") if levels_avail else pd.DataFrame()

            # Matchup — carrega inline (já está pré-computado)
            matchup_df    = fetch_df("matchup_matrix")
            matchup_ready = not matchup_df.empty

            logger.info("GitHub analytics carregados — %d batalhas.", n)

            return CacheSnapshot(
                cards_ref=cards_ref,
                card_stats=card_stats,
                card_stats_by_arena=card_stats_by_arena,
                card_stats_by_trophy=card_stats_by_trophy,
                meta_scatter=meta_scatter,
                top_decks=top_decks,
                synergies=synergies,
                crown_dist=crown_dist,
                elixir_eff=elixir_eff,
                card_stats_by_level=card_stats_by_level,
                deck_level_wr=deck_level_wr,
                levels_available=levels_avail,
                collection_dist_available=False,
                summary=summary,
                matchup_stats=matchup_df if matchup_ready else None,
                matchup_ready=matchup_ready,
                loaded=True,
                loaded_at=datetime.utcnow(),
            )

        except Exception:
            logger.exception("Falha ao carregar analytics do GitHub, usando fallback.")
            return None

    # ── SQL path (PostgreSQL disponível) ──────────────────────────────────────

    def _build_from_sql(self, cards_ref: dict) -> CacheSnapshot:
        from analytics.sql_analytics import (
            card_synergies_sql,
            card_win_rate_by_arena_sql,
            card_win_rate_by_level_sql,
            card_win_rate_by_trophy_sql,
            card_win_rate_overall_sql,
            crown_distribution_sql,
            deck_avg_level_win_rate_sql,
            deck_win_rates_sql,
            elixir_win_rate_sql,
            get_battle_count,
            level_data_available_sql,
            summary_stats,
            usage_vs_winrate_sql,
        )

        n = get_battle_count()

        if n == 0:
            logger.warning("Banco sem batalhas — analytics pulado. Aguardando coleta inicial.")
            return CacheSnapshot(cards_ref=cards_ref)

        logger.info("Computando analytics via SQL (%d batalhas)...", n)
        use_db = True

        card_stats           = _cached("card_stats",           card_win_rate_overall_sql,                         n, use_db)
        card_stats_by_arena  = _cached("card_stats_by_arena",  card_win_rate_by_arena_sql,                        n, use_db)
        card_stats_by_trophy = _cached("card_stats_by_trophy", card_win_rate_by_trophy_sql,                       n, use_db)
        meta_scatter         = _cached("meta_scatter",         lambda: usage_vs_winrate_sql(min_games=200),       n, use_db)
        top_decks            = _cached("top_decks",            lambda: deck_win_rates_sql(min_games=5),           n, use_db)
        synergies            = _cached("synergies",            lambda: card_synergies_sql(min_games=100),         n, use_db)
        crown_dist           = _cached("crown_dist",           crown_distribution_sql,                            n, use_db)
        elixir_eff           = _cached("elixir_eff",           elixir_win_rate_sql,                               n, use_db)
        levels_available     = level_data_available_sql()
        card_stats_by_level  = _cached("card_stats_by_level",  lambda: card_win_rate_by_level_sql(min_games=30),  n, use_db) if levels_available else pd.DataFrame()
        deck_level_wr        = _cached("deck_level_wr",        lambda: deck_avg_level_win_rate_sql(min_games=50), n, use_db) if levels_available else pd.DataFrame()
        card_collection_dist = _cached("card_collection_dist", card_collection_distribution, n, use_db)

        # Enriquece card_name a partir de cards_ref (SQL retorna string vazia).
        # Feito ANTES de publicar — o snapshot já nasce completo.
        for df in (card_stats, card_stats_by_arena, card_stats_by_trophy,
                   meta_scatter, card_stats_by_level):
            if not df.empty and "card_id" in df.columns and "card_name" in df.columns:
                df["card_name"] = df["card_id"].map(
                    lambda cid: cards_ref.get(str(cid), {}).get("name", cid)
                )

        summary = summary_stats(
            total_cards=len(cards_ref),
            levels_available=levels_available,
        )
        logger.info("Cache SQL pronto — %d batalhas.", n)

        return CacheSnapshot(
            cards_ref=cards_ref,
            card_stats=card_stats,
            card_stats_by_arena=card_stats_by_arena,
            card_stats_by_trophy=card_stats_by_trophy,
            meta_scatter=meta_scatter,
            top_decks=top_decks,
            synergies=synergies,
            crown_dist=crown_dist,
            elixir_eff=elixir_eff,
            card_stats_by_level=card_stats_by_level,
            deck_level_wr=deck_level_wr,
            levels_available=levels_available,
            card_collection_dist=card_collection_dist,
            collection_dist_available=not card_collection_dist.empty,
            summary=summary,
            loaded=True,
            loaded_at=datetime.utcnow(),
        )

    def _compute_matchup_sql(self, snap: CacheSnapshot) -> None:
        logger.info("Computando matchup stats via SQL em background...")
        from analytics.sql_analytics import card_matchup_stats_sql, get_battle_count

        try:
            n = get_battle_count()
            cached = _load_from_db("matchup_matrix", n)
            if cached is not None and not cached.empty:
                self._publish_matchup(cached)
                logger.info("Matchup carregado do banco — %d pares.", len(cached))
                return

            matchup = card_matchup_stats_sql(min_encounters=100)
            self._publish_matchup(matchup)
            logger.info("Matchup SQL pronto — %d pares.", len(matchup))
            _save_to_db("matchup_matrix", matchup, n)
        except Exception:
            logger.exception("Erro ao computar matchup stats via SQL")

    # ── Pandas path (fallback NDJSON) ─────────────────────────────────────────

    def _build_from_pandas(self, cards_ref: dict) -> CacheSnapshot:
        raw = load_battles()
        df = run_full_audit(raw)
        n = len(df)
        use_db = False

        if n == 0:
            logger.warning("Banco sem batalhas — analytics pulado. Aguardando coleta inicial.")
            return CacheSnapshot(cards_ref=cards_ref)

        logger.info("Computando analytics via Pandas (%d batalhas)...", n)
        card_stats           = _cached("card_stats",           lambda: card_win_rate_overall(df),                    n, use_db)
        card_stats_by_arena  = _cached("card_stats_by_arena",  lambda: card_win_rate_by_arena(df),                   n, use_db)
        card_stats_by_trophy = _cached("card_stats_by_trophy", lambda: card_win_rate_by_trophy(df),                  n, use_db)
        meta_scatter         = _cached("meta_scatter",         lambda: usage_vs_winrate(df, min_games=200),          n, use_db)
        top_decks            = _cached("top_decks",            lambda: deck_win_rates(df, min_games=5),              n, use_db)
        synergies            = _cached("synergies",            lambda: card_synergies(df, min_games=100),            n, use_db)
        crown_dist           = _cached("crown_dist",           lambda: crown_distribution(df),                       n, use_db)
        elixir_eff           = _cached("elixir_eff",           lambda: elixir_win_rate(df),                          n, use_db)
        levels_available     = level_data_available(df)
        card_stats_by_level  = _cached("card_stats_by_level",  lambda: card_win_rate_by_level(df, min_games=30),     n, use_db) if levels_available else pd.DataFrame()
        deck_level_wr        = _cached("deck_level_wr",        lambda: deck_avg_level_win_rate(df, min_games=50),    n, use_db) if levels_available else pd.DataFrame()
        card_collection_dist = _cached("card_collection_dist", card_collection_distribution, n, use_db)

        summary = {
            "total_battles":      n,
            "period_start":       str(df["battle_time"].min().date()),
            "period_end":         str(df["battle_time"].max().date()),
            "total_cards":        len(cards_ref),
            "total_arenas":       int(df["arena_name"].nunique()),
            "avg_elixir_winner":  round(float(df["winner_elixir_avg"].mean()), 3),
            "avg_elixir_loser":   round(float(df["loser_elixir_avg"].mean()), 3),
            "levels_available":   levels_available,
            "trophy_ranges":      (
                df["trophy_range"].value_counts().sort_index().apply(int).to_dict()
            ),
        }
        logger.info("Cache Pandas pronto — %d batalhas carregadas.", n)

        return CacheSnapshot(
            df=df,
            cards_ref=cards_ref,
            card_stats=card_stats,
            card_stats_by_arena=card_stats_by_arena,
            card_stats_by_trophy=card_stats_by_trophy,
            meta_scatter=meta_scatter,
            top_decks=top_decks,
            synergies=synergies,
            crown_dist=crown_dist,
            elixir_eff=elixir_eff,
            card_stats_by_level=card_stats_by_level,
            deck_level_wr=deck_level_wr,
            levels_available=levels_available,
            card_collection_dist=card_collection_dist,
            collection_dist_available=not card_collection_dist.empty,
            summary=summary,
            loaded=True,
            loaded_at=datetime.utcnow(),
        )

    def _compute_matchup(self, snap: CacheSnapshot) -> None:
        logger.info("Computando matchup stats em background...")
        try:
            use_db = _db_cache_available()
            n = len(snap.df)

            if use_db:
                cached = _load_from_db("matchup_matrix", n)
                if cached is not None and not cached.empty:
                    self._publish_matchup(cached)
                    logger.info("Matchup carregado do banco — %d pares.", len(cached))
                    return

            from analytics.card_matchup import card_matchup_stats_optimized
            matchup = card_matchup_stats_optimized(snap.df, min_encounters=100)
            self._publish_matchup(matchup)
            logger.info("Matchup stats prontos — %d pares.", len(matchup))

            if use_db:
                _save_to_db("matchup_matrix", matchup, n)
        except Exception:
            logger.exception("Erro ao computar matchup stats via Pandas")


cache = AppCache()
