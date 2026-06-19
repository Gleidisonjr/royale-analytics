from fastapi import APIRouter, Query
from sqlalchemy import text
from typing import Optional

from app.cache import cache
from db.database import engine

router = APIRouter(prefix="/api/trends", tags=["trends"])

# Trophy tier labels used across endpoints
TROPHY_TIERS = [
    ("Baixo (<5k)",    0,     5000),
    ("Médio (5-7k)",   5000,  7000),
    ("Alto (7-9k)",    7000,  9000),
    ("Elite (9k+)",    9000,  99999),
]

WINDOWS = {
    "1d":  "1 day",
    "7d":  "7 days",
    "15d": "15 days",
    "30d": "30 days",
}


def _enrich(rows: list[dict]) -> list[dict]:
    ref = cache.cards_ref
    for r in rows:
        cid = str(r.get("card_id", ""))
        r["icon_url"] = ref.get(cid, {}).get("iconUrl", "")
        r["elixir"]   = ref.get(cid, {}).get("elixirCost", 0)
        r["rarity"]   = ref.get(cid, {}).get("rarity", "")
    return rows


@router.get("/summary")
def get_trends_summary(window: str = Query("7d")):
    interval = WINDOWS.get(window, "7 days")
    with engine.connect() as conn:
        row = conn.execute(text(f"""
            SELECT
                COUNT(*)                                          AS total_battles,
                ROUND(AVG(winner_elixir_avg)::numeric, 2)        AS avg_winner_elixir,
                ROUND(AVG(winner_crowns)::numeric, 2)            AS avg_crowns,
                SUM(CASE WHEN winner_crowns = 3 THEN 1 ELSE 0 END)::float / COUNT(*) AS three_crown_rate,
                MIN(battle_time)                                  AS from_date,
                MAX(battle_time)                                  AS to_date
            FROM battles
            WHERE battle_time >= NOW() - INTERVAL '{interval}'
        """)).mappings().fetchone()

        top_card = conn.execute(text(f"""
            WITH cards AS (
                SELECT json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names)
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT card_id, MAX(card_name) AS card_name, COUNT(*) AS appearances
            FROM cards
            GROUP BY card_id
            ORDER BY appearances DESC
            LIMIT 1
        """)).mappings().fetchone()

        best_wr = conn.execute(text(f"""
            WITH all_cards AS (
                SELECT json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name,
                       1 AS is_win
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names),
                       0
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT card_id, MAX(card_name) AS card_name,
                   ROUND(AVG(is_win)::numeric, 4) AS win_rate,
                   COUNT(*) AS appearances
            FROM all_cards
            GROUP BY card_id
            HAVING COUNT(*) >= 200
            ORDER BY win_rate DESC
            LIMIT 1
        """)).mappings().fetchone()

    ref = cache.cards_ref

    def enrich_card(r):
        if not r:
            return None
        cid = str(r["card_id"])
        return {
            "card_id":   r["card_id"],
            "card_name": r["card_name"],
            "icon_url":  ref.get(cid, {}).get("iconUrl", ""),
            "elixir":    ref.get(cid, {}).get("elixirCost", 0),
        }

    return {
        "window":          window,
        "total_battles":   row["total_battles"],
        "avg_winner_elixir": float(row["avg_winner_elixir"] or 0),
        "avg_crowns":      float(row["avg_crowns"] or 0),
        "three_crown_rate": round(float(row["three_crown_rate"] or 0), 4),
        "from_date":       str(row["from_date"]) if row["from_date"] else None,
        "to_date":         str(row["to_date"]) if row["to_date"] else None,
        "most_used_card":  {**(enrich_card(top_card) or {}), "appearances": top_card["appearances"]} if top_card else None,
        "best_winrate_card": {**(enrich_card(best_wr) or {}), "win_rate": float(best_wr["win_rate"]), "appearances": best_wr["appearances"]} if best_wr else None,
    }


@router.get("/cards")
def get_trend_cards(
    window: str = Query("7d"),
    limit:  int = Query(30, ge=1, le=121),
    sort_by: str = Query("win_rate"),
    min_games: int = Query(100, ge=1),
):
    interval = WINDOWS.get(window, "7 days")
    order_col = "win_rate" if sort_by not in ("win_rate", "appearances", "usage_rate") else sort_by

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            WITH all_cards AS (
                SELECT json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name,
                       1 AS is_win
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names),
                       0
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            ),
            totals AS (SELECT COUNT(*) AS total_battles FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}')
            SELECT
                card_id,
                MAX(card_name)                              AS card_name,
                COUNT(*)                                    AS appearances,
                SUM(is_win)                                 AS wins,
                ROUND(AVG(is_win)::numeric, 4)              AS win_rate,
                ROUND(COUNT(*)::numeric / (SELECT total_battles FROM totals) / 8, 4) AS usage_rate
            FROM all_cards
            GROUP BY card_id
            HAVING COUNT(*) >= :min_games
            ORDER BY {order_col} DESC
            LIMIT :limit
        """), {"min_games": min_games, "limit": limit}).mappings().fetchall()

    result = [dict(r) for r in rows]
    result = _enrich(result)
    return [
        {**r, "win_rate": float(r["win_rate"]), "usage_rate": float(r["usage_rate"])}
        for r in result
    ]


@router.get("/evolution")
def get_trend_evolution(
    window: str = Query("30d"),
    top_n:  int = Query(8, ge=3, le=15),
):
    interval = WINDOWS.get(window, "30 days")

    # Determine bucket size based on window
    bucket = "week" if window in ("3m", "6m", "9m", "12m") else "day"

    with engine.connect() as conn:
        # Get top N cards by usage in the window
        top_cards = conn.execute(text(f"""
            WITH all_cards AS (
                SELECT json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names)
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT card_id, MAX(card_name) AS card_name, COUNT(*) AS appearances
            FROM all_cards
            GROUP BY card_id
            ORDER BY appearances DESC
            LIMIT :top_n
        """), {"top_n": top_n}).mappings().fetchall()

        card_ids = [r["card_id"] for r in top_cards]
        card_names = {r["card_id"]: r["card_name"] for r in top_cards}

        if not card_ids:
            return {"series": [], "buckets": []}

        placeholders = ", ".join(f"'{cid}'" for cid in card_ids)

        series_rows = conn.execute(text(f"""
            WITH all_cards AS (
                SELECT
                    date_trunc('{bucket}', battle_time) AS bucket,
                    json_array_elements_text(winner_deck) AS card_id,
                    1 AS is_win
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT
                    date_trunc('{bucket}', battle_time),
                    json_array_elements_text(loser_deck),
                    0
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT
                bucket,
                card_id,
                ROUND(AVG(is_win)::numeric, 4) AS win_rate,
                COUNT(*) AS appearances
            FROM all_cards
            WHERE card_id IN ({placeholders})
            GROUP BY bucket, card_id
            HAVING COUNT(*) >= 20
            ORDER BY bucket, card_id
        """)).mappings().fetchall()

    ref = cache.cards_ref
    buckets_set = sorted({str(r["bucket"])[:10] for r in series_rows})

    by_card: dict[str, dict] = {}
    for cid in card_ids:
        icon = ref.get(cid, {}).get("iconUrl", "")
        by_card[cid] = {
            "card_id":   cid,
            "card_name": card_names[cid],
            "icon_url":  icon,
            "elixir":    ref.get(cid, {}).get("elixirCost", 0),
            "data":      {},
        }

    for r in series_rows:
        cid = r["card_id"]
        if cid in by_card:
            by_card[cid]["data"][str(r["bucket"])[:10]] = float(r["win_rate"])

    series = [
        {
            "card_id":   v["card_id"],
            "card_name": v["card_name"],
            "icon_url":  v["icon_url"],
            "elixir":    v["elixir"],
            "points":    [{"bucket": b, "win_rate": v["data"].get(b)} for b in buckets_set],
        }
        for v in by_card.values()
    ]

    return {"buckets": buckets_set, "series": series}


@router.get("/elixir-winrate")
def get_elixir_winrate():
    """H1: elixir médio do deck vs win rate — binned por 0.5 de elixir."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH all_decks AS (
                SELECT winner_elixir_avg AS elixir, 1 AS won
                FROM battles WHERE winner_elixir_avg BETWEEN 2.0 AND 7.0
                UNION ALL
                SELECT loser_elixir_avg, 0
                FROM battles WHERE loser_elixir_avg BETWEEN 2.0 AND 7.0
            )
            SELECT
                ROUND(elixir * 2) / 2.0 AS elixir_bin,
                COUNT(*)                AS n,
                ROUND(AVG(won)::numeric, 4) AS win_rate
            FROM all_decks
            GROUP BY elixir_bin
            HAVING COUNT(*) >= 500
            ORDER BY elixir_bin
        """)).mappings().fetchall()
    return [
        {"elixir_bin": float(r["elixir_bin"]), "n": r["n"], "win_rate": float(r["win_rate"])}
        for r in rows
    ]


@router.get("/meta-by-trophy")
def get_meta_by_trophy():
    """H3: top 8 cartas por faixa de troféus — uso e win rate."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH trophy_cards AS (
                SELECT
                    CASE
                        WHEN winner_starting_trophies < 5000 THEN 'Baixo (<5k)'
                        WHEN winner_starting_trophies < 7000 THEN 'Médio (5-7k)'
                        WHEN winner_starting_trophies < 9000 THEN 'Alto (7-9k)'
                        ELSE 'Elite (9k+)'
                    END AS tier,
                    json_array_elements_text(winner_deck) AS card_id,
                    json_array_elements_text(winner_deck_names) AS card_name,
                    1 AS is_win
                FROM battles
                UNION ALL
                SELECT
                    CASE
                        WHEN loser_starting_trophies < 5000 THEN 'Baixo (<5k)'
                        WHEN loser_starting_trophies < 7000 THEN 'Médio (5-7k)'
                        WHEN loser_starting_trophies < 9000 THEN 'Alto (7-9k)'
                        ELSE 'Elite (9k+)'
                    END,
                    json_array_elements_text(loser_deck),
                    json_array_elements_text(loser_deck_names),
                    0
                FROM battles
            ),
            ranked AS (
                SELECT tier, card_id, MAX(card_name) AS card_name,
                       COUNT(*) AS appearances,
                       ROUND(AVG(is_win)::numeric, 4) AS win_rate,
                       ROW_NUMBER() OVER (PARTITION BY tier ORDER BY COUNT(*) DESC) AS rn
                FROM trophy_cards
                GROUP BY tier, card_id
                HAVING COUNT(*) >= 200
            )
            SELECT tier, card_name, appearances, win_rate
            FROM ranked WHERE rn <= 8
            ORDER BY tier, appearances DESC
        """)).mappings().fetchall()

    ref = cache.cards_ref
    result: dict = {}
    for r in rows:
        tier = r["tier"]
        if tier not in result:
            result[tier] = []
        result[tier].append({
            "card_name":   r["card_name"],
            "appearances": r["appearances"],
            "win_rate":    float(r["win_rate"]),
        })
    return result


@router.get("/three-crown-profile")
def get_three_crown_profile():
    """H5: elixir médio e troféus por número de coroas marcadas."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT
                winner_crowns,
                COUNT(*) AS n,
                ROUND(AVG(winner_elixir_avg)::numeric, 3) AS avg_elixir,
                ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY winner_elixir_avg)::numeric, 3) AS median_elixir,
                ROUND(AVG(winner_starting_trophies)::numeric, 0) AS avg_trophies
            FROM battles
            WHERE winner_elixir_avg IS NOT NULL
            GROUP BY winner_crowns
            ORDER BY winner_crowns
        """)).mappings().fetchall()
    return [
        {
            "crowns":        r["winner_crowns"],
            "n":             r["n"],
            "avg_elixir":    float(r["avg_elixir"] or 0),
            "median_elixir": float(r["median_elixir"] or 0),
            "avg_trophies":  float(r["avg_trophies"] or 0),
        }
        for r in rows
    ]


@router.get("/volatility")
def get_card_volatility(top_n: int = Query(15, ge=5, le=30)):
    """H6: cartas com maior oscilação de win rate semana a semana."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH weekly AS (
                SELECT date_trunc('week', battle_time) AS week,
                       json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name,
                       1 AS is_win
                FROM battles
                UNION ALL
                SELECT date_trunc('week', battle_time),
                       json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names),
                       0
                FROM battles
            )
            SELECT card_id, MAX(card_name) AS card_name,
                   COUNT(DISTINCT week) AS weeks_present,
                   ROUND(STDDEV(win_rate_val)::numeric, 5) AS wr_std,
                   ROUND((MAX(win_rate_val) - MIN(win_rate_val))::numeric, 4) AS wr_range,
                   ROUND(AVG(win_rate_val)::numeric, 4) AS avg_wr
            FROM (
                SELECT week, card_id, MAX(card_name) AS card_name,
                       AVG(is_win) AS win_rate_val
                FROM weekly
                GROUP BY week, card_id
                HAVING COUNT(*) >= 300
            ) sub
            GROUP BY card_id
            HAVING COUNT(DISTINCT week) >= 4
            ORDER BY wr_std DESC
            LIMIT :top_n
        """), {"top_n": top_n}).mappings().fetchall()

    ref = cache.cards_ref
    return [
        {
            "card_id":       r["card_id"],
            "card_name":     r["card_name"],
            "icon_url":      ref.get(str(r["card_id"]), {}).get("iconUrl", ""),
            "weeks_present": r["weeks_present"],
            "wr_std":        float(r["wr_std"] or 0),
            "wr_range":      float(r["wr_range"] or 0),
            "avg_wr":        float(r["avg_wr"] or 0),
        }
        for r in rows
    ]


# ── Shared trophy tiers (5 buckets of ~2k trophies each) ──────────────────────
TROPHY_TIERS_5 = [
    ("4k–6k",   4000,  6000),
    ("6k–8k",   6000,  8000),
    ("8k–10k",  8000, 10000),
    ("10k–12k", 10000, 12000),
    ("12k–15k", 12000, 15001),
]


@router.get("/legendary-winrate")
def get_legendary_winrate(window: str = Query("30d")):
    """H7: win rate de decks com vs sem cartas Lendárias."""
    interval = WINDOWS.get(window, "30 days")
    ref = cache.cards_ref
    legendary_ids = {k for k, v in ref.items() if (v.get("rarity") or "").lower() == "legendary"}
    leg_list = ", ".join(f"'{cid}'" for cid in legendary_ids)

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            WITH deck_class AS (
                SELECT
                    CASE WHEN (
                        SELECT COUNT(*) FROM json_array_elements_text(winner_deck) AS c
                        WHERE c IN ({leg_list})
                    ) > 0 THEN 'Com Lendária' ELSE 'Sem Lendária' END AS class,
                    1 AS won
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT
                    CASE WHEN (
                        SELECT COUNT(*) FROM json_array_elements_text(loser_deck) AS c
                        WHERE c IN ({leg_list})
                    ) > 0 THEN 'Com Lendária' ELSE 'Sem Lendária' END,
                    0
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT class, COUNT(*) AS n, ROUND(AVG(won)::numeric, 4) AS win_rate
            FROM deck_class
            GROUP BY class
            ORDER BY class
        """)).mappings().fetchall()

        leg_rows = conn.execute(text(f"""
            WITH leg_cards AS (
                SELECT json_array_elements_text(winner_deck) AS card_id,
                       json_array_elements_text(winner_deck_names) AS card_name,
                       1 AS is_win
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
                UNION ALL
                SELECT json_array_elements_text(loser_deck),
                       json_array_elements_text(loser_deck_names),
                       0
                FROM battles WHERE battle_time >= NOW() - INTERVAL '{interval}'
            )
            SELECT card_id, MAX(card_name) AS card_name,
                   COUNT(*) AS appearances,
                   ROUND(AVG(is_win)::numeric, 4) AS win_rate
            FROM leg_cards
            WHERE card_id IN ({leg_list})
            GROUP BY card_id
            HAVING COUNT(*) >= 100
            ORDER BY win_rate DESC
            LIMIT 12
        """)).mappings().fetchall()

    by_class = {r["class"]: r for r in rows}
    with_leg    = by_class.get("Com Lendária")
    without_leg = by_class.get("Sem Lendária")
    return {
        "with_legendary":    {"games": with_leg["n"],    "win_rate": float(with_leg["win_rate"])}    if with_leg    else None,
        "without_legendary": {"games": without_leg["n"], "win_rate": float(without_leg["win_rate"])} if without_leg else None,
        "top_legendaries": [
            {
                "card_id":    r["card_id"],
                "card_name":  r["card_name"],
                "appearances": r["appearances"],
                "win_rate":   float(r["win_rate"]),
                "icon_url":   ref.get(str(r["card_id"]), {}).get("iconUrl", ""),
                "elixir":     ref.get(str(r["card_id"]), {}).get("elixirCost", 0),
            }
            for r in leg_rows
        ],
    }


@router.get("/elixir-by-tier")
def get_elixir_by_tier(window: str = Query("30d")):
    """H8 + H9: win rate por (elixir_bin × trophy_tier) — cicle decks por tier."""
    interval = WINDOWS.get(window, "30 days")
    tiers_sql = " ".join(
        f"WHEN winner_starting_trophies BETWEEN {lo} AND {hi-1} THEN '{label}'"
        for label, lo, hi in TROPHY_TIERS_5
    )
    tiers_sql_l = " ".join(
        f"WHEN loser_starting_trophies BETWEEN {lo} AND {hi-1} THEN '{label}'"
        for label, lo, hi in TROPHY_TIERS_5
    )

    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            WITH all_decks AS (
                SELECT CASE {tiers_sql} END AS tier,
                       ROUND(winner_elixir_avg * 2) / 2.0 AS elixir_bin,
                       1 AS won
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg BETWEEN 2.0 AND 6.5
                UNION ALL
                SELECT CASE {tiers_sql_l} END,
                       ROUND(loser_elixir_avg * 2) / 2.0,
                       0
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND loser_elixir_avg BETWEEN 2.0 AND 6.5
            )
            SELECT tier, elixir_bin,
                   COUNT(*) AS n,
                   ROUND(AVG(won)::numeric, 4) AS win_rate
            FROM all_decks
            WHERE tier IS NOT NULL
            GROUP BY tier, elixir_bin
            HAVING COUNT(*) >= 200
            ORDER BY tier, elixir_bin
        """)).mappings().fetchall()

    tier_order = [t[0] for t in TROPHY_TIERS_5]
    result: dict = {t: [] for t in tier_order}
    for r in rows:
        if r["tier"] in result:
            result[r["tier"]].append({
                "elixir_bin": float(r["elixir_bin"]),
                "n":          r["n"],
                "win_rate":   float(r["win_rate"]),
            })
    return result


@router.get("/elixir-advantage")
def get_elixir_advantage(window: str = Query("30d")):
    """H9: win rate por diferença de elixir médio (winner - loser)."""
    interval = WINDOWS.get(window, "30 days")
    with engine.connect() as conn:
        # Scenario counts (% of battles where cheaper deck won)
        rows = conn.execute(text(f"""
            WITH adv AS (
                SELECT
                    CASE
                        WHEN winner_elixir_avg < loser_elixir_avg THEN 'Venceu com menos elixir'
                        WHEN winner_elixir_avg > loser_elixir_avg THEN 'Venceu com mais elixir'
                        ELSE 'Elixir igual'
                    END AS scenario,
                    COUNT(*) AS n
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg IS NOT NULL
                  AND loser_elixir_avg  IS NOT NULL
                GROUP BY 1
            ),
            total AS (SELECT SUM(n) AS t FROM adv)
            SELECT scenario, n, ROUND(n * 100.0 / t, 1) AS pct
            FROM adv, total
            ORDER BY n DESC
        """)).mappings().fetchall()

        # For each elixir diff bin: win_rate of the player with that relative diff
        # Uses both winner (won=1) and loser (won=0) perspectives so diff 0 = 50%
        bins = conn.execute(text(f"""
            SELECT
                ROUND((diff) * 2) / 2.0 AS diff,
                COUNT(*) AS n,
                ROUND(AVG(won)::numeric, 4) AS win_rate
            FROM (
                SELECT winner_elixir_avg - loser_elixir_avg AS diff, 1 AS won
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg IS NOT NULL AND loser_elixir_avg IS NOT NULL
                  AND ABS(winner_elixir_avg - loser_elixir_avg) <= 3.0
                UNION ALL
                SELECT loser_elixir_avg - winner_elixir_avg AS diff, 0 AS won
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg IS NOT NULL AND loser_elixir_avg IS NOT NULL
                  AND ABS(winner_elixir_avg - loser_elixir_avg) <= 3.0
            ) t
            GROUP BY 1
            ORDER BY 1
        """)).mappings().fetchall()

    return {
        "scenarios": [
            {"label": r["scenario"], "n": r["n"], "pct": float(r["pct"])}
            for r in rows
        ],
        "diff_distribution": [
            {"diff": float(r["diff"]), "n": r["n"], "win_rate": float(r["win_rate"])}
            for r in bins
        ],
    }


@router.get("/meta-diversity")
def get_meta_diversity(window: str = Query("7d")):
    """Concentração do meta: diversidade de decks vencedores e domínio dos top-N."""
    interval = WINDOWS.get(window, "7 days")
    with engine.connect() as conn:
        # Normalise deck by sorting card names → comparable string
        rows = conn.execute(text(f"""
            WITH deck_counts AS (
                SELECT
                    array_to_string(
                        ARRAY(SELECT x FROM jsonb_array_elements_text(winner_deck_names::jsonb) x ORDER BY x),
                        ','
                    ) AS deck_key,
                    COUNT(*) AS n
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_deck_names IS NOT NULL
                  AND winner_deck_names::text NOT IN ('null', '[]')
                GROUP BY 1
            )
            SELECT deck_key, n,
                   SUM(n) OVER () AS total,
                   ROW_NUMBER() OVER (ORDER BY n DESC) AS rank
            FROM deck_counts
            ORDER BY n DESC
            LIMIT 200
        """)).mappings().fetchall()

        total_battles = conn.execute(text(f"""
            SELECT COUNT(*) FROM battles
            WHERE battle_time >= NOW() - INTERVAL '{interval}'
        """)).scalar() or 1

    total = int(rows[0]["total"]) if rows else 1
    top5_pct  = round(sum(int(r["n"]) for r in rows if int(r["rank"]) <= 5)  * 100 / total, 1)
    top10_pct = round(sum(int(r["n"]) for r in rows if int(r["rank"]) <= 10) * 100 / total, 1)
    unique_decks = len(rows)  # up to 200 — note approximate

    # Shannon entropy (bits) over the 200 observed
    import math
    entropy = 0.0
    for r in rows:
        p = int(r["n"]) / total
        entropy -= p * math.log2(p)

    return {
        "window":        window,
        "total_battles": int(total_battles),
        "unique_decks":  unique_decks,
        "top5_pct":      top5_pct,
        "top10_pct":     top10_pct,
        "entropy_bits":  round(entropy, 2),
        "top_decks": [
            {
                "rank":    int(r["rank"]),
                "deck":    r["deck_key"],
                "n":       int(r["n"]),
                "pct":     round(int(r["n"]) * 100 / total, 2),
            }
            for r in rows[:10]
        ],
    }


@router.get("/activity-heatmap")
def get_activity_heatmap():
    """Heatmap de batalhas: cruzamento hora UTC × dia da semana (0=Dom … 6=Sáb)."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT
                EXTRACT(DOW  FROM battle_time)::int  AS weekday,
                EXTRACT(HOUR FROM battle_time)::int  AS hour,
                COUNT(*)                             AS battles
            FROM battles
            WHERE battle_time IS NOT NULL
            GROUP BY weekday, hour
            ORDER BY weekday, hour
        """)).mappings().fetchall()

    # Normalise to 0-1 for colour intensity
    vals = [int(r["battles"]) for r in rows]
    max_val = max(vals) if vals else 1

    return [
        {
            "weekday": r["weekday"],
            "hour":    r["hour"],
            "battles": int(r["battles"]),
            "intensity": round(int(r["battles"]) / max_val, 4),
        }
        for r in rows
    ]


@router.get("/level-advantage")
def get_level_advantage(window: str = Query("30d")):
    """H12: Vantagem de nível de carta impacta o resultado da batalha?"""
    interval = WINDOWS.get(window, "30 days")
    with engine.connect() as conn:
        # Scenario breakdown: winner had higher/equal/lower avg card level
        scenarios = conn.execute(text(f"""
            WITH level_data AS (
                SELECT
                    (SELECT ROUND(AVG(v::numeric), 1)
                     FROM jsonb_array_elements_text(winner_card_levels::jsonb) v
                     WHERE v ~ '^[0-9]+$') AS w_avg,
                    (SELECT ROUND(AVG(v::numeric), 1)
                     FROM jsonb_array_elements_text(loser_card_levels::jsonb) v
                     WHERE v ~ '^[0-9]+$') AS l_avg
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_card_levels IS NOT NULL
                  AND loser_card_levels  IS NOT NULL
                  AND winner_card_levels::text NOT IN ('null', '[]')
                  AND loser_card_levels::text  NOT IN ('null', '[]')
            )
            SELECT
                CASE
                    WHEN w_avg > l_avg + 0.5 THEN 'Venceu com cartas superiores'
                    WHEN w_avg < l_avg - 0.5 THEN 'Venceu com cartas inferiores'
                    ELSE 'Níveis equivalentes'
                END AS scenario,
                COUNT(*) AS n
            FROM level_data
            WHERE w_avg IS NOT NULL AND l_avg IS NOT NULL
            GROUP BY 1
            ORDER BY n DESC
        """)).mappings().fetchall()

        # Distribution by level diff bucket (-4 to +4)
        dist = conn.execute(text(f"""
            WITH level_data AS (
                SELECT
                    (SELECT ROUND(AVG(v::numeric), 0)::int
                     FROM jsonb_array_elements_text(winner_card_levels::jsonb) v
                     WHERE v ~ '^[0-9]+$') AS w_avg,
                    (SELECT ROUND(AVG(v::numeric), 0)::int
                     FROM jsonb_array_elements_text(loser_card_levels::jsonb) v
                     WHERE v ~ '^[0-9]+$') AS l_avg
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_card_levels IS NOT NULL
                  AND loser_card_levels  IS NOT NULL
                  AND winner_card_levels::text NOT IN ('null', '[]')
                  AND loser_card_levels::text  NOT IN ('null', '[]')
            )
            SELECT (w_avg - l_avg) AS diff, COUNT(*) AS n
            FROM level_data
            WHERE w_avg IS NOT NULL AND l_avg IS NOT NULL
              AND (w_avg - l_avg) BETWEEN -5 AND 5
            GROUP BY 1
            ORDER BY 1
        """)).mappings().fetchall()

    total_scenarios = sum(int(r["n"]) for r in scenarios)
    total_dist = sum(int(r["n"]) for r in dist)
    return {
        "scenarios": [
            {
                "scenario": r["scenario"],
                "n":        int(r["n"]),
                "pct":      round(int(r["n"]) * 100 / total_scenarios, 1) if total_scenarios else 0,
            }
            for r in scenarios
        ],
        "distribution": [
            {
                "diff": int(r["diff"]),
                "n":    int(r["n"]),
                "pct":  round(int(r["n"]) * 100 / total_dist, 1) if total_dist else 0,
            }
            for r in dist
        ],
    }


@router.get("/crowns-by-trophy")
def get_crowns_by_trophy():
    """H10: Distribuição de coroas por faixa de troféus — jogadores elite fazem mais 3-coroas?"""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH tiers AS (
                SELECT
                    CASE
                        WHEN winner_starting_trophies < 5000 THEN 'Baixo (<5k)'
                        WHEN winner_starting_trophies < 7000 THEN 'Médio (5-7k)'
                        WHEN winner_starting_trophies < 9000 THEN 'Alto (7-9k)'
                        ELSE 'Elite (9k+)'
                    END AS trophy_tier,
                    winner_crowns AS crowns
                FROM battles
                WHERE winner_starting_trophies IS NOT NULL
            ),
            agg AS (
                SELECT trophy_tier, crowns, COUNT(*) AS cnt
                FROM tiers
                GROUP BY trophy_tier, crowns
            ),
            totals AS (
                SELECT trophy_tier, SUM(cnt) AS total FROM agg GROUP BY trophy_tier
            )
            SELECT agg.trophy_tier, agg.crowns, agg.cnt,
                ROUND(agg.cnt * 100.0 / totals.total, 1) AS pct
            FROM agg JOIN totals USING (trophy_tier)
            ORDER BY
                CASE agg.trophy_tier
                    WHEN 'Baixo (<5k)'   THEN 1
                    WHEN 'Médio (5-7k)'  THEN 2
                    WHEN 'Alto (7-9k)'   THEN 3
                    ELSE 4
                END,
                agg.crowns
        """)).mappings().fetchall()

    return [
        {"trophy_tier": r["trophy_tier"], "crowns": r["crowns"],
         "count": r["cnt"], "pct": float(r["pct"])}
        for r in rows
    ]


@router.get("/activity")
def get_activity():
    """H11: Volume de batalhas e taxa de 3-coroas por hora UTC e dia da semana."""
    with engine.connect() as conn:
        by_hour = conn.execute(text("""
            SELECT
                EXTRACT(HOUR FROM battle_time)::int AS hour,
                COUNT(*) AS battles,
                ROUND(SUM(CASE WHEN winner_crowns = 3 THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS three_crown_pct
            FROM battles
            WHERE battle_time IS NOT NULL
            GROUP BY hour
            ORDER BY hour
        """)).mappings().fetchall()

        by_weekday = conn.execute(text("""
            SELECT
                EXTRACT(DOW FROM battle_time)::int AS weekday,
                COUNT(*) AS battles,
                ROUND(SUM(CASE WHEN winner_crowns = 3 THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS three_crown_pct
            FROM battles
            WHERE battle_time IS NOT NULL
            GROUP BY weekday
            ORDER BY weekday
        """)).mappings().fetchall()

    DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
    return {
        "by_hour": [
            {"hour": r["hour"], "battles": r["battles"],
             "three_crown_pct": float(r["three_crown_pct"])}
            for r in by_hour
        ],
        "by_weekday": [
            {"weekday": r["weekday"], "weekday_name": DOW[r["weekday"]],
             "battles": r["battles"], "three_crown_pct": float(r["three_crown_pct"])}
            for r in by_weekday
        ],
    }


@router.get("/archetypes")
def get_archetypes(window: str = Query("30d")):
    """Classifica decks em Ciclo/Controle/Beatdown pelo elixir médio e retorna distribuição + matchups."""
    interval = WINDOWS.get(window, "30 days")
    # Thresholds: Ciclo < 3.0, Controle 3.0-3.8, Beatdown > 3.8
    with engine.connect() as conn:
        total_row = conn.execute(text(f"""
            SELECT COUNT(*) AS n
            FROM battles
            WHERE battle_time >= NOW() - INTERVAL '{interval}'
              AND winner_elixir_avg BETWEEN 2.0 AND 7.0
              AND loser_elixir_avg  BETWEEN 2.0 AND 7.0
        """)).mappings().fetchone()
        total_battles = int(total_row["n"] or 0)

        dist_rows = conn.execute(text(f"""
            WITH base AS (
                SELECT winner_elixir_avg AS elixir, 1 AS won
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg BETWEEN 2.0 AND 7.0
                  AND loser_elixir_avg  BETWEEN 2.0 AND 7.0
                UNION ALL
                SELECT loser_elixir_avg, 0
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg BETWEEN 2.0 AND 7.0
                  AND loser_elixir_avg  BETWEEN 2.0 AND 7.0
            ),
            classified AS (
                SELECT
                    CASE WHEN elixir < 3.0 THEN 'Ciclo'
                         WHEN elixir <= 3.8 THEN 'Controle'
                         ELSE 'Beatdown' END AS archetype,
                    won
                FROM base
            ),
            agg AS (
                SELECT archetype, COUNT(*) AS games, SUM(won) AS wins
                FROM classified GROUP BY archetype
            ),
            total AS (SELECT SUM(games) AS t FROM agg)
            SELECT
                archetype,
                games,
                wins,
                ROUND(wins::numeric / NULLIF(games,0) * 100, 1) AS win_rate_pct,
                ROUND(games::numeric / NULLIF(total.t,0) * 100, 1) AS pct
            FROM agg, total
            ORDER BY games DESC
        """)).mappings().fetchall()

        matchup_rows = conn.execute(text(f"""
            WITH classified AS (
                SELECT
                    CASE WHEN winner_elixir_avg < 3.0 THEN 'Ciclo'
                         WHEN winner_elixir_avg <= 3.8 THEN 'Controle'
                         ELSE 'Beatdown' END AS winner_arch,
                    CASE WHEN loser_elixir_avg < 3.0 THEN 'Ciclo'
                         WHEN loser_elixir_avg <= 3.8 THEN 'Controle'
                         ELSE 'Beatdown' END AS loser_arch
                FROM battles
                WHERE battle_time >= NOW() - INTERVAL '{interval}'
                  AND winner_elixir_avg BETWEEN 2.0 AND 7.0
                  AND loser_elixir_avg  BETWEEN 2.0 AND 7.0
            )
            SELECT winner_arch AS attacker, loser_arch AS defender, COUNT(*) AS wins
            FROM classified
            GROUP BY winner_arch, loser_arch
            ORDER BY attacker, defender
        """)).mappings().fetchall()

    # Build matchup win rates: for (A,B) find wins_A_vs_B and wins_B_vs_A
    win_map: dict[tuple, int] = {(r["attacker"], r["defender"]): int(r["wins"]) for r in matchup_rows}
    archetypes = ["Beatdown", "Ciclo", "Controle"]
    matchups = []
    for a in archetypes:
        for b in archetypes:
            wins_a = win_map.get((a, b), 0)
            wins_b = win_map.get((b, a), 0)
            total_ab = wins_a + wins_b
            matchups.append({
                "attacker": a,
                "defender": b,
                "wins": wins_a,
                "n": total_ab,
                "win_rate": round(wins_a / total_ab, 4) if total_ab else None,
            })

    return {
        "window": window,
        "total_battles": total_battles,
        "thresholds": {"ciclo_max": 3.0, "controle_max": 3.8},
        "distribution": [
            {
                "archetype": r["archetype"],
                "games": int(r["games"]),
                "wins": int(r["wins"]),
                "win_rate": float(r["win_rate_pct"]) / 100,
                "pct": float(r["pct"]),
            }
            for r in dist_rows
        ],
        "matchups": matchups,
    }


@router.get("/card-trending")
def get_card_trending():
    """Trending de cartas: compara win rate de hoje vs ontem. Retorna top risers e fallers."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH daily AS (
                SELECT
                    card_id,
                    DATE(battle_time) AS day,
                    COUNT(*) AS games,
                    SUM(CASE WHEN side = 'winner' THEN 1 ELSE 0 END) AS wins
                FROM (
                    SELECT battle_time, jsonb_array_elements(winner_deck::jsonb)->>'id' AS card_id, 'winner' AS side
                    FROM battles WHERE battle_time >= NOW() - INTERVAL '2 days'
                    UNION ALL
                    SELECT battle_time, jsonb_array_elements(loser_deck::jsonb)->>'id'  AS card_id, 'loser'  AS side
                    FROM battles WHERE battle_time >= NOW() - INTERVAL '2 days'
                ) sub
                GROUP BY card_id, day
            ),
            today    AS (SELECT * FROM daily WHERE day = CURRENT_DATE),
            yesterday AS (SELECT * FROM daily WHERE day = CURRENT_DATE - 1)
            SELECT
                t.card_id,
                t.games                                          AS games_today,
                ROUND(t.wins::numeric / NULLIF(t.games,0), 4)   AS wr_today,
                y.games                                          AS games_yesterday,
                ROUND(y.wins::numeric / NULLIF(y.games,0), 4)   AS wr_yesterday,
                ROUND(
                    (t.wins::numeric / NULLIF(t.games,0)) -
                    (y.wins::numeric / NULLIF(y.games,0)),
                4) AS wr_delta
            FROM today t
            JOIN yesterday y USING (card_id)
            WHERE t.games >= 50 AND y.games >= 50
            ORDER BY wr_delta DESC
        """)).mappings().fetchall()

    cards_ref = cache.cards_ref or {}
    result = [
        {
            "card_id":        r["card_id"],
            "card_name":      cards_ref.get(str(r["card_id"]), {}).get("name", r["card_id"]),
            "wr_today":       float(r["wr_today"]) if r["wr_today"] else None,
            "wr_yesterday":   float(r["wr_yesterday"]) if r["wr_yesterday"] else None,
            "wr_delta":       float(r["wr_delta"]) if r["wr_delta"] else 0.0,
            "games_today":    int(r["games_today"]),
        }
        for r in rows
    ]
    return {
        "risers": result[:8],
        "fallers": list(reversed(result[-8:])),
        "total_cards": len(result),
    }


@router.get("/elixir-efficiency")
def get_elixir_efficiency():
    """H14: Quem usa menos elixir médio por carta ganha mais?
    Compara winner_elixir_avg vs loser_elixir_avg e agrupa por faixa de troféus."""
    with engine.connect() as conn:
        overall = conn.execute(text("""
            SELECT
                ROUND(AVG(winner_elixir_avg)::numeric, 3) AS avg_winner_elixir,
                ROUND(AVG(loser_elixir_avg)::numeric,  3) AS avg_loser_elixir,
                ROUND(AVG(winner_elixir_avg - loser_elixir_avg)::numeric, 3) AS avg_diff,
                COUNT(*) AS battles
            FROM battles
            WHERE winner_elixir_avg IS NOT NULL AND loser_elixir_avg IS NOT NULL
        """)).mappings().fetchone()

        by_range = conn.execute(text("""
            SELECT
                CASE
                    WHEN (winner_starting_trophies + loser_starting_trophies)/2 < 5000  THEN '<5k'
                    WHEN (winner_starting_trophies + loser_starting_trophies)/2 < 7000  THEN '5-7k'
                    WHEN (winner_starting_trophies + loser_starting_trophies)/2 < 9000  THEN '7-9k'
                    ELSE '9k+'
                END AS trophy_range,
                ROUND(AVG(winner_elixir_avg)::numeric, 3) AS avg_winner_elixir,
                ROUND(AVG(loser_elixir_avg)::numeric,  3) AS avg_loser_elixir,
                ROUND(AVG(winner_elixir_avg - loser_elixir_avg)::numeric, 3) AS avg_diff,
                COUNT(*) AS battles
            FROM battles
            WHERE winner_elixir_avg IS NOT NULL AND loser_elixir_avg IS NOT NULL
            GROUP BY 1
            ORDER BY MIN((winner_starting_trophies + loser_starting_trophies)/2)
        """)).mappings().fetchall()

    return {
        "overall": {
            "avg_winner_elixir": float(overall["avg_winner_elixir"]) if overall["avg_winner_elixir"] else None,
            "avg_loser_elixir":  float(overall["avg_loser_elixir"])  if overall["avg_loser_elixir"]  else None,
            "avg_diff":          float(overall["avg_diff"])           if overall["avg_diff"]           else None,
            "battles":           int(overall["battles"]),
        },
        "by_trophy_range": [
            {
                "trophy_range":       r["trophy_range"],
                "avg_winner_elixir":  float(r["avg_winner_elixir"]) if r["avg_winner_elixir"] else None,
                "avg_loser_elixir":   float(r["avg_loser_elixir"])  if r["avg_loser_elixir"]  else None,
                "avg_diff":           float(r["avg_diff"])           if r["avg_diff"]           else None,
                "battles":            int(r["battles"]),
            }
            for r in by_range
        ],
    }


@router.get("/fast-cycle")
def get_fast_cycle():
    """H15: Decks de ciclo rápido (<3.5 elixir médio) têm vantagem?
    Agrupa batalhas por faixa de elixir do deck vencedor e calcula win rate."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT
                CASE
                    WHEN winner_elixir_avg < 3.0 THEN 'Ultra ciclo (<3.0)'
                    WHEN winner_elixir_avg < 3.5 THEN 'Ciclo rápido (3.0-3.5)'
                    WHEN winner_elixir_avg < 4.0 THEN 'Médio (3.5-4.0)'
                    ELSE 'Pesado (4.0+)'
                END AS elixir_bucket,
                MIN(winner_elixir_avg)   AS elixir_min,
                COUNT(*)                 AS wins,
                ROUND(AVG(winner_elixir_avg)::numeric, 2) AS avg_elixir
            FROM battles
            WHERE winner_elixir_avg IS NOT NULL
            GROUP BY 1
            ORDER BY MIN(winner_elixir_avg)
        """)).mappings().fetchall()

        total_battles = conn.execute(text(
            "SELECT COUNT(*) AS n FROM battles WHERE winner_elixir_avg IS NOT NULL"
        )).scalar()

    result = []
    for r in rows:
        wins = int(r["wins"])
        win_rate = round(wins / total_battles, 4) if total_battles else 0
        result.append({
            "elixir_bucket": r["elixir_bucket"],
            "wins":          wins,
            "win_rate":      win_rate,
            "avg_elixir":    float(r["avg_elixir"]) if r["avg_elixir"] else None,
        })

    return {
        "total_battles": int(total_battles) if total_battles else 0,
        "buckets": result,
        "insight": "win_rate representa proporção de vitórias — maior % = arquétipo domina o meta",
    }


@router.get("/meta-snapshot")
def get_meta_snapshot():
    """Top 5 cartas por win rate a cada dia nos últimos 3 dias.
    Mostra como o meta mudou dia a dia."""
    with engine.connect() as conn:
        rows = conn.execute(text("""
            WITH daily AS (
                SELECT
                    DATE(battle_time AT TIME ZONE 'UTC')            AS day,
                    jsonb_array_elements(deck::jsonb)->>'id'         AS card_id,
                    COUNT(*)                                         AS games,
                    SUM(1)                                           AS wins
                FROM (
                    SELECT battle_time, winner_deck AS deck FROM battles
                    WHERE battle_time >= CURRENT_DATE - INTERVAL '3 days'
                ) w
                GROUP BY 1, 2
                HAVING COUNT(*) >= 30
            )
            SELECT
                day::text,
                card_id,
                games,
                wins,
                ROUND(wins::numeric / NULLIF(games, 0), 4) AS win_rate,
                ROW_NUMBER() OVER (PARTITION BY day ORDER BY wins::numeric / NULLIF(games,0) DESC) AS rn
            FROM daily
            ORDER BY day DESC, rn
        """)).mappings().fetchall()

    ref = cache.cards_ref or {}
    days: dict = {}
    for r in rows:
        if int(r["rn"]) > 5:
            continue
        day = str(r["day"])
        if day not in days:
            days[day] = []
        cid = str(r["card_id"])
        days[day].append({
            "card_id":   cid,
            "card_name": ref.get(cid, {}).get("name", cid),
            "win_rate":  float(r["win_rate"]) if r["win_rate"] else None,
            "games":     int(r["games"]),
            "rank":      int(r["rn"]),
        })

    return {
        "days": [{"date": d, "top_cards": cards} for d, cards in sorted(days.items(), reverse=True)],
        "total_days": len(days),
    }


@router.get("/archetype-compare")
def get_archetype_compare(window: str = Query("30d")):
    """Win rate por arquétipo (Ciclo/Controle/Beatdown) × faixa de troféus."""
    interval = WINDOWS.get(window, "30 days")
    with engine.connect() as conn:
        rows = conn.execute(text(f"""
            WITH winners AS (
                SELECT
                    CASE WHEN winner_starting_trophies < 5000 THEN 'Baixo (<5k)'
                         WHEN winner_starting_trophies < 7000 THEN 'Médio (5-7k)'
                         WHEN winner_starting_trophies < 9000 THEN 'Alto (7-9k)'
                         ELSE 'Elite (9k+)'
                    END AS trophy_range,
                    CASE WHEN winner_elixir_avg < 3.0  THEN 'Ciclo'
                         WHEN winner_elixir_avg <= 3.8 THEN 'Controle'
                         ELSE 'Beatdown'
                    END AS archetype,
                    1 AS won
                FROM battles
                WHERE winner_elixir_avg IS NOT NULL
                  AND winner_starting_trophies IS NOT NULL
                  AND battle_time >= NOW() - INTERVAL '{interval}'
            ),
            losers AS (
                SELECT
                    CASE WHEN loser_starting_trophies < 5000 THEN 'Baixo (<5k)'
                         WHEN loser_starting_trophies < 7000 THEN 'Médio (5-7k)'
                         WHEN loser_starting_trophies < 9000 THEN 'Alto (7-9k)'
                         ELSE 'Elite (9k+)'
                    END AS trophy_range,
                    CASE WHEN loser_elixir_avg < 3.0  THEN 'Ciclo'
                         WHEN loser_elixir_avg <= 3.8 THEN 'Controle'
                         ELSE 'Beatdown'
                    END AS archetype,
                    0 AS won
                FROM battles
                WHERE loser_elixir_avg IS NOT NULL
                  AND loser_starting_trophies IS NOT NULL
                  AND battle_time >= NOW() - INTERVAL '{interval}'
            ),
            combined AS (
                SELECT trophy_range, archetype, won FROM winners
                UNION ALL
                SELECT trophy_range, archetype, won FROM losers
            )
            SELECT
                trophy_range,
                archetype,
                COUNT(*)        AS games,
                SUM(won)        AS wins,
                ROUND(SUM(won)::numeric / NULLIF(COUNT(*), 0) * 100, 1) AS win_rate_pct
            FROM combined
            GROUP BY trophy_range, archetype
            HAVING COUNT(*) >= 50
            ORDER BY
                CASE trophy_range
                    WHEN 'Baixo (<5k)'   THEN 1
                    WHEN 'Médio (5-7k)'  THEN 2
                    WHEN 'Alto (7-9k)'   THEN 3
                    ELSE 4
                END,
                archetype
        """)).mappings().fetchall()

    ranges_map: dict = {}
    for r in rows:
        rng = r["trophy_range"]
        if rng not in ranges_map:
            ranges_map[rng] = []
        ranges_map[rng].append({
            "archetype": r["archetype"],
            "games":     int(r["games"]),
            "wins":      int(r["wins"]),
            "win_rate":  float(r["win_rate_pct"]) / 100,
        })

    range_order = ["Baixo (<5k)", "Médio (5-7k)", "Alto (7-9k)", "Elite (9k+)"]
    return {
        "window":  window,
        "ranges": [
            {"range": rng, "archetypes": ranges_map[rng]}
            for rng in range_order
            if rng in ranges_map
        ],
    }
