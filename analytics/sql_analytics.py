"""
SQL-based analytics — todos os cálculos rodam diretamente no PostgreSQL.
Substitui o carregamento do DataFrame de batalhas em memória, permitindo
dataset ilimitado. Retorna DataFrames com esquemas idênticos às versões Pandas.
"""

from __future__ import annotations

import logging

import pandas as pd
from sqlalchemy import text

from analytics.stats_utils import add_wilson_columns

logger = logging.getLogger(__name__)

# ── Expressão SQL para faixas de troféus ─────────────────────────────────────
_TROPHY_RANGE = """
    CASE
        WHEN (COALESCE(winner_starting_trophies,0)+COALESCE(loser_starting_trophies,0))/2.0 <  3000 THEN '<3k'
        WHEN (COALESCE(winner_starting_trophies,0)+COALESCE(loser_starting_trophies,0))/2.0 <  5000 THEN '3-5k'
        WHEN (COALESCE(winner_starting_trophies,0)+COALESCE(loser_starting_trophies,0))/2.0 <  7000 THEN '5-7k'
        WHEN (COALESCE(winner_starting_trophies,0)+COALESCE(loser_starting_trophies,0))/2.0 <  9000 THEN '7-9k'
        WHEN (COALESCE(winner_starting_trophies,0)+COALESCE(loser_starting_trophies,0))/2.0 < 12000 THEN '9-12k'
        ELSE '12k+'
    END
"""

# Número de batalhas recentes usado para deck_win_rates e synergies
# (evita auto-join quadrático em tabelas muito grandes)
_RECENT_BATTLES = 300_000


def _eng():
    from db.database import engine
    return engine


def _read(sql: str, **params) -> pd.DataFrame:
    with _eng().connect() as conn:
        return pd.read_sql(text(sql), conn, params=params or None)


def _read_heavy(sql: str, work_mem: str = "256MB", **params) -> pd.DataFrame:
    """Queries com ORDER BY/UNION grandes — seta work_mem alto para evitar temp files em disco."""
    with _eng().connect() as conn:
        conn.execute(text(f"SET LOCAL work_mem = '{work_mem}'"))
        return pd.read_sql(text(sql), conn, params=params or None)


# ── Contagem e summary ────────────────────────────────────────────────────────

def get_battle_count() -> int:
    with _eng().connect() as conn:
        row = conn.execute(text("SELECT COUNT(*) FROM battles")).fetchone()
    return int(row[0]) if row else 0


def summary_stats(total_cards: int = 0, levels_available: bool = False) -> dict:
    with _eng().connect() as conn:
        row = conn.execute(text("""
            SELECT
                COUNT(*)                                           AS total_battles,
                MIN(battle_time)                                   AS period_start,
                MAX(battle_time)                                   AS period_end,
                COUNT(DISTINCT arena_name)                         AS total_arenas,
                ROUND(AVG(winner_elixir_avg)::numeric, 3)          AS avg_elixir_winner,
                ROUND(AVG(loser_elixir_avg)::numeric,  3)          AS avg_elixir_loser
            FROM battles
        """)).fetchone()

        trophy_rows = conn.execute(text(f"""
            SELECT {_TROPHY_RANGE} AS rng, COUNT(*) AS cnt
            FROM battles GROUP BY 1
        """)).fetchall()

    return {
        "total_battles":     int(row[0]),
        "period_start":      str(row[1].date()) if row[1] else None,
        "period_end":        str(row[2].date()) if row[2] else None,
        "total_cards":       total_cards,
        "total_arenas":      int(row[3]),
        "avg_elixir_winner": float(row[4] or 0),
        "avg_elixir_loser":  float(row[5] or 0),
        "levels_available":  levels_available,
        "trophy_ranges":     {r[0]: int(r[1]) for r in trophy_rows},
    }


# ── Card stats ────────────────────────────────────────────────────────────────

def card_win_rate_overall_sql(min_games: int = 1) -> pd.DataFrame:
    sql = """
        WITH total AS (SELECT COUNT(*) AS n FROM battles),
        cards AS (
            SELECT card_id,
                   SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   COUNT(*) AS games_played
            FROM (
                SELECT json_array_elements_text(winner_deck) AS card_id, true  AS won FROM battles
                UNION ALL
                SELECT json_array_elements_text(loser_deck)  AS card_id, false AS won FROM battles
            ) t
            GROUP BY card_id
        )
        SELECT
            c.card_id,
            c.games_played,
            c.wins,
            ROUND((c.wins::float / NULLIF(c.games_played, 0))::numeric, 4)       AS win_rate,
            ROUND((c.games_played::float / NULLIF(2.0 * t.n, 0))::numeric, 4)   AS usage_rate
        FROM cards c, total t
        WHERE c.games_played >= :min_games
        ORDER BY c.games_played DESC
    """
    df = _read(sql, min_games=min_games)
    df["card_id"]   = df["card_id"].astype(str)
    df["card_name"] = ""
    return add_wilson_columns(df)


def card_win_rate_by_arena_sql() -> pd.DataFrame:
    sql = """
        WITH total AS (SELECT COUNT(*) AS n FROM battles),
        cards AS (
            SELECT arena_id, arena_name, card_id,
                   SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   COUNT(*) AS games_played
            FROM (
                SELECT arena_id, arena_name, json_array_elements_text(winner_deck) AS card_id, true  AS won FROM battles
                UNION ALL
                SELECT arena_id, arena_name, json_array_elements_text(loser_deck)  AS card_id, false AS won FROM battles
            ) t
            GROUP BY arena_id, arena_name, card_id
        )
        SELECT
            c.arena_id, c.arena_name, c.card_id,
            c.games_played, c.wins,
            ROUND((c.wins::float / NULLIF(c.games_played, 0))::numeric, 4)     AS win_rate,
            ROUND((c.games_played::float / NULLIF(2.0 * t.n, 0))::numeric, 4) AS usage_rate
        FROM cards c, total t
        ORDER BY c.games_played DESC
    """
    df = _read(sql)
    df["card_id"]   = df["card_id"].astype(str)
    df["card_name"] = ""
    return add_wilson_columns(df)


def card_win_rate_by_trophy_sql() -> pd.DataFrame:
    sql = f"""
        WITH total AS (SELECT COUNT(*) AS n FROM battles),
        cards AS (
            SELECT trophy_range, card_id,
                   SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins,
                   COUNT(*) AS games_played
            FROM (
                SELECT {_TROPHY_RANGE} AS trophy_range,
                       json_array_elements_text(winner_deck) AS card_id, true  AS won FROM battles
                UNION ALL
                SELECT {_TROPHY_RANGE} AS trophy_range,
                       json_array_elements_text(loser_deck)  AS card_id, false AS won FROM battles
            ) t
            GROUP BY trophy_range, card_id
        )
        SELECT
            c.trophy_range, c.card_id,
            c.games_played, c.wins,
            ROUND((c.wins::float / NULLIF(c.games_played, 0))::numeric, 4)     AS win_rate,
            ROUND((c.games_played::float / NULLIF(2.0 * t.n, 0))::numeric, 4) AS usage_rate
        FROM cards c, total t
        ORDER BY c.games_played DESC
    """
    df = _read(sql)
    df["card_id"]   = df["card_id"].astype(str)
    df["card_name"] = ""
    return add_wilson_columns(df)


def usage_vs_winrate_sql(min_games: int = 200) -> pd.DataFrame:
    df = card_win_rate_overall_sql(min_games=min_games)
    if df.empty:
        return df
    avg_wr = float(df["win_rate"].mean())
    avg_ur = float(df["usage_rate"].mean())
    df["quadrant"] = df.apply(
        lambda r: (
            "Dominante"     if r["win_rate"] > avg_wr and r["usage_rate"] > avg_ur else
            "Nichada"       if r["win_rate"] > avg_wr and r["usage_rate"] < avg_ur else
            "Popular fraca" if r["win_rate"] < avg_wr and r["usage_rate"] > avg_ur else
            "Negligenciada"
        ),
        axis=1,
    )
    return df


# ── Crown / elixir ────────────────────────────────────────────────────────────

def crown_distribution_sql() -> pd.DataFrame:
    df = _read("""
        SELECT winner_crowns AS crowns, COUNT(*) AS count
        FROM battles GROUP BY winner_crowns ORDER BY winner_crowns
    """)
    if df.empty:
        return df
    df["pct"] = (df["count"] / df["count"].sum()).round(4)
    return df


def elixir_win_rate_sql() -> pd.DataFrame:
    sql = """
        WITH bins AS (
            SELECT ROUND((winner_elixir_avg * 4)::numeric) / 4 AS elixir_mid, true  AS won
            FROM battles WHERE winner_elixir_avg IS NOT NULL
            UNION ALL
            SELECT ROUND((loser_elixir_avg  * 4)::numeric) / 4 AS elixir_mid, false AS won
            FROM battles WHERE loser_elixir_avg  IS NOT NULL
        )
        SELECT
            elixir_mid::float,
            COUNT(*)                                              AS games,
            SUM(won::int)                                         AS wins,
            ROUND((SUM(won::int)::float / NULLIF(COUNT(*),0))::numeric, 4) AS win_rate
        FROM bins
        WHERE elixir_mid IS NOT NULL
        GROUP BY elixir_mid
        ORDER BY elixir_mid
    """
    df = _read(sql)
    if df.empty:
        return df
    # Compatibilidade de schema com versão Pandas
    df["elixir_bin"] = df["elixir_mid"].apply(
        lambda x: f"({float(x)-0.125:.2f}, {float(x)+0.125:.2f}]"
    )
    return df[["elixir_bin", "elixir_mid", "games", "win_rate"]]


# ── Deck stats ────────────────────────────────────────────────────────────────

def deck_win_rates_sql(min_games: int = 5) -> pd.DataFrame:
    sql = f"""
        WITH recent AS (
            SELECT winner_deck, loser_deck, winner_deck_names, loser_deck_names,
                   winner_elixir_avg, loser_elixir_avg
            FROM battles
            ORDER BY battle_time DESC
            LIMIT {_RECENT_BATTLES}
        ),
        decks AS (
            SELECT
                (SELECT string_agg(e, ',' ORDER BY e)
                 FROM json_array_elements_text(winner_deck) e)  AS deck_key,
                winner_deck        AS deck_ids,
                winner_deck_names  AS deck_names,
                winner_elixir_avg  AS elixir_avg,
                true               AS won
            FROM recent
            UNION ALL
            SELECT
                (SELECT string_agg(e, ',' ORDER BY e)
                 FROM json_array_elements_text(loser_deck) e)   AS deck_key,
                loser_deck         AS deck_ids,
                loser_deck_names   AS deck_names,
                loser_elixir_avg   AS elixir_avg,
                false              AS won
            FROM recent
        ),
        agg AS (
            SELECT
                deck_key,
                COUNT(*)                                                            AS games,
                SUM(won::int)                                                       AS wins,
                ROUND(AVG(elixir_avg)::numeric, 3)                                 AS avg_elixir
            FROM decks
            GROUP BY deck_key
            HAVING COUNT(*) >= :min_games
        ),
        first_decks AS (
            SELECT DISTINCT ON (deck_key) deck_key, deck_ids, deck_names
            FROM decks ORDER BY deck_key
        )
        SELECT
            a.deck_key,
            a.games,
            a.wins,
            ROUND((a.wins::float / NULLIF(a.games, 0))::numeric, 4) AS win_rate,
            a.avg_elixir,
            f.deck_ids,
            f.deck_names
        FROM agg a
        JOIN first_decks f ON f.deck_key = a.deck_key
        ORDER BY a.games DESC, win_rate DESC
        LIMIT 5000
    """
    with _eng().connect() as conn:
        conn.execute(text("SET LOCAL work_mem = '256MB'"))
        return pd.read_sql(text(sql), conn, params={"min_games": min_games})


def card_synergies_sql(min_games: int = 100) -> pd.DataFrame:
    sql = f"""
        WITH recent AS (
            SELECT id, winner_deck, loser_deck
            FROM battles
            ORDER BY battle_time DESC
            LIMIT {_RECENT_BATTLES}
        ),
        card_appearances AS (
            SELECT id, json_array_elements_text(winner_deck) AS card_id, true  AS won, 'w' AS side FROM recent
            UNION ALL
            SELECT id, json_array_elements_text(loser_deck)  AS card_id, false AS won, 'l' AS side FROM recent
        )
        SELECT
            a.card_id AS card_a,
            b.card_id AS card_b,
            COUNT(*)  AS games,
            SUM(a.won::int)  AS wins,
            ROUND((SUM(a.won::int)::float / NULLIF(COUNT(*),0))::numeric, 4) AS win_rate
        FROM card_appearances a
        JOIN card_appearances b
          ON a.id = b.id AND a.side = b.side AND a.card_id < b.card_id
        GROUP BY a.card_id, b.card_id
        HAVING COUNT(*) >= :min_games
        ORDER BY win_rate DESC
        LIMIT 10000
    """
    with _eng().connect() as conn:
        conn.execute(text("SET LOCAL work_mem = '256MB'"))
        df = pd.read_sql(text(sql), conn, params={"min_games": min_games})
    if df.empty:
        return df
    avg = float(df["win_rate"].mean()) or 0.5
    df["lift"]   = (df["win_rate"] / avg).round(3)
    df["card_a"] = df["card_a"].astype(str)
    df["card_b"] = df["card_b"].astype(str)
    return df


# ── Card levels ───────────────────────────────────────────────────────────────

def level_data_available_sql() -> bool:
    with _eng().connect() as conn:
        row = conn.execute(text("""
            SELECT 1 FROM battles
            WHERE winner_card_levels IS NOT NULL
              AND winner_card_levels::text NOT IN ('null','[]')
            LIMIT 1
        """)).fetchone()
    return row is not None


def card_win_rate_by_level_sql(min_games: int = 30) -> pd.DataFrame:
    sql = """
        WITH levels AS (
            SELECT d.card_id, l.lvl::int AS card_level, true AS won
            FROM battles b
            CROSS JOIN LATERAL
                json_array_elements_text(b.winner_deck) WITH ORDINALITY AS d(card_id, pos)
            JOIN LATERAL (
                SELECT val AS lvl, ord AS pos
                FROM json_array_elements_text(b.winner_card_levels) WITH ORDINALITY AS t(val, ord)
            ) l ON l.pos = d.pos
            WHERE b.winner_card_levels IS NOT NULL
              AND b.winner_card_levels::text NOT IN ('null','[]')
            UNION ALL
            SELECT d.card_id, l.lvl::int AS card_level, false AS won
            FROM battles b
            CROSS JOIN LATERAL
                json_array_elements_text(b.loser_deck) WITH ORDINALITY AS d(card_id, pos)
            JOIN LATERAL (
                SELECT val AS lvl, ord AS pos
                FROM json_array_elements_text(b.loser_card_levels) WITH ORDINALITY AS t(val, ord)
            ) l ON l.pos = d.pos
            WHERE b.loser_card_levels IS NOT NULL
              AND b.loser_card_levels::text NOT IN ('null','[]')
        )
        SELECT
            card_id,
            card_level,
            COUNT(*)       AS games_played,
            SUM(won::int)  AS wins,
            ROUND((SUM(won::int)::float / NULLIF(COUNT(*),0))::numeric, 4) AS win_rate
        FROM levels
        WHERE card_level BETWEEN 1 AND 16
        GROUP BY card_id, card_level
        HAVING COUNT(*) >= :min_games
        ORDER BY card_id, card_level
    """
    df = _read(sql, min_games=min_games)
    if df.empty:
        return df
    df["card_id"]   = df["card_id"].astype(str)
    df["card_name"] = ""
    return add_wilson_columns(df)


def deck_avg_level_win_rate_sql(min_games: int = 50) -> pd.DataFrame:
    sql = """
        WITH level_avgs AS (
            SELECT ROUND(AVG(lvl::numeric)) AS level_bin, true  AS won
            FROM battles b
            CROSS JOIN LATERAL json_array_elements_text(b.winner_card_levels) AS t(lvl)
            WHERE b.winner_card_levels IS NOT NULL
              AND b.winner_card_levels::text NOT IN ('null','[]')
            GROUP BY b.id
            UNION ALL
            SELECT ROUND(AVG(lvl::numeric)) AS level_bin, false AS won
            FROM battles b
            CROSS JOIN LATERAL json_array_elements_text(b.loser_card_levels) AS t(lvl)
            WHERE b.loser_card_levels IS NOT NULL
              AND b.loser_card_levels::text NOT IN ('null','[]')
            GROUP BY b.id
        )
        SELECT
            level_bin AS deck_avg_level,
            COUNT(*)      AS games,
            SUM(won::int) AS wins,
            ROUND((SUM(won::int)::float / NULLIF(COUNT(*),0))::numeric, 4) AS win_rate
        FROM level_avgs
        GROUP BY level_bin
        HAVING COUNT(*) >= :min_games
        ORDER BY level_bin
    """
    df = _read(sql, min_games=min_games)
    if df.empty:
        return df
    return add_wilson_columns(df, wins_col="wins", n_col="games")


# ── Arenas ────────────────────────────────────────────────────────────────────

def arenas_sql() -> pd.DataFrame:
    return _read("""
        SELECT arena_id, arena_name, COUNT(*) AS battle_count
        FROM battles
        GROUP BY arena_id, arena_name
        ORDER BY battle_count DESC
    """)


# ── Matchup ───────────────────────────────────────────────────────────────────

def card_matchup_stats_sql(min_encounters: int = 100) -> pd.DataFrame:
    """
    Matriz de matchup via SQL: produto cruzado winner_deck × loser_deck por batalha.
    Mais eficiente que a versão Pandas para datasets grandes.
    """
    sql = f"""
        WITH recent AS (
            SELECT id, winner_deck, loser_deck
            FROM battles
            ORDER BY battle_time DESC
            LIMIT {_RECENT_BATTLES}
        ),
        winner_cards AS (
            SELECT id, json_array_elements_text(winner_deck) AS winner_card FROM recent
        ),
        loser_cards AS (
            SELECT id, json_array_elements_text(loser_deck) AS loser_card FROM recent
        ),
        raw_pairs AS (
            SELECT w.winner_card AS card_a, l.loser_card AS card_b, COUNT(*) AS a_wins
            FROM winner_cards w
            JOIN loser_cards l ON w.id = l.id
            GROUP BY w.winner_card, l.loser_card
        )
        SELECT
            p1.card_a                                                  AS winner_card,
            p1.card_b                                                  AS loser_card,
            p1.a_wins,
            COALESCE(p2.a_wins, 0)                                    AS b_wins,
            p1.a_wins + COALESCE(p2.a_wins, 0)                        AS encounters,
            CASE
                WHEN p1.a_wins + COALESCE(p2.a_wins, 0) > 0
                THEN ROUND((p1.a_wins::float /
                     (p1.a_wins + COALESCE(p2.a_wins, 0)))::numeric, 4)
                ELSE 0.5
            END AS win_rate
        FROM raw_pairs p1
        LEFT JOIN raw_pairs p2 ON p2.card_a = p1.card_b AND p2.card_b = p1.card_a
        WHERE p1.card_a < p1.card_b
          AND p1.a_wins + COALESCE(p2.a_wins, 0) >= :min_encounters
    """
    with _eng().connect() as conn:
        df = pd.read_sql(text(sql), conn, params={"min_encounters": min_encounters})
    return df


def card_pair_matchup_sql(
    my_cards: list[str],
    opp_cards: list[str],
    trophy_range: str | None = None,
    arena_id: int | None = None,
    min_encounters: int = 20,
) -> pd.DataFrame:
    """
    Win rates pairwise: my_card (no deck vencedor) vs opp_card (no deck perdedor).
    Colunas retornadas: my_card, opp_card, win_rate, encounters.
    Filtros opcionais: trophy_range (ex: '7-9k'), arena_id.
    """
    import re as _re
    for c in my_cards + opp_cards:
        if not _re.match(r'^[\w.+-]+$', str(c)):
            raise ValueError(f"ID de carta inválido: {c!r}")

    valid_trophy_ranges = {"<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"}
    if trophy_range and trophy_range not in valid_trophy_ranges:
        raise ValueError(f"trophy_range inválido: {trophy_range!r}")

    my_str  = ", ".join(f"'{c}'" for c in my_cards)
    opp_str = ", ".join(f"'{c}'" for c in opp_cards)

    filters = []
    params: dict = {"min_encounters": min_encounters}

    if trophy_range:
        filters.append(f"({_TROPHY_RANGE.strip()}) = :trophy_range")
        params["trophy_range"] = trophy_range

    if arena_id is not None:
        filters.append("arena_id = :arena_id")
        params["arena_id"] = arena_id

    where = ("WHERE " + " AND ".join(filters)) if filters else ""

    sql = f"""
        WITH base AS (
            SELECT id, winner_deck, loser_deck
            FROM battles
            {where}
            ORDER BY battle_time DESC
            LIMIT {_RECENT_BATTLES}
        ),
        winner_cards AS (
            SELECT id, json_array_elements_text(winner_deck) AS card_id FROM base
        ),
        loser_cards AS (
            SELECT id, json_array_elements_text(loser_deck)  AS card_id FROM base
        ),
        my_wins AS (
            SELECT w.card_id AS my_card, l.card_id AS opp_card, COUNT(*) AS wins
            FROM winner_cards w
            JOIN loser_cards l ON w.id = l.id
            WHERE w.card_id IN ({my_str}) AND l.card_id IN ({opp_str})
            GROUP BY w.card_id, l.card_id
        ),
        opp_wins AS (
            SELECT l.card_id AS my_card, w.card_id AS opp_card, COUNT(*) AS wins
            FROM winner_cards w
            JOIN loser_cards l ON w.id = l.id
            WHERE w.card_id IN ({opp_str}) AND l.card_id IN ({my_str})
            GROUP BY l.card_id, w.card_id
        )
        SELECT
            m.my_card,
            m.opp_card,
            m.wins + COALESCE(o.wins, 0)                                          AS encounters,
            CASE
                WHEN m.wins + COALESCE(o.wins, 0) > 0
                THEN ROUND((m.wins::float / (m.wins + COALESCE(o.wins, 0)))::numeric, 4)
                ELSE 0.5
            END                                                                   AS win_rate
        FROM my_wins m
        LEFT JOIN opp_wins o ON o.my_card = m.my_card AND o.opp_card = m.opp_card
        WHERE m.wins + COALESCE(o.wins, 0) >= :min_encounters
    """
    return _read(sql, **params)
