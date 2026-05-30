"""
BFS Crawler — coleta batalhas, perfis e decks atuais de milhares de jogadores.

Por visita de jogador coletamos:
  1. Battle log → batalhas Ladder normalizadas → battles.ndjson
  2. Perfil completo → snapshot do jogador → players.ndjson
  3. Deck atual → meta em tempo real → current_decks.ndjson
  4. Tags de oponentes → fila BFS para expansão
"""

import asyncio
import json
import logging
import sys
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
load_dotenv(Path(__file__).parent.parent / ".env")

from api_client import NotFoundError, RoyaleAPIError, RoyaleClient

# ── Config ────────────────────────────────────────────────────────────────────

DATA_DIR      = Path(__file__).parent.parent / "data" / "raw"
BATTLES_FILE  = DATA_DIR / "battles.ndjson"
PLAYERS_FILE  = DATA_DIR / "players.ndjson"
DECKS_FILE    = DATA_DIR / "current_decks.ndjson"
VISITED_FILE  = DATA_DIR / "visited_tags.txt"

SEED_LOCATION_IDS = [
    57000038,  # Brasil
    57000233,  # USA
    57000105,  # Japão
    57000069,  # França
    57000083,  # Alemanha
    57000114,  # Coreia do Sul
]

MIN_CLAN_TROPHIES  = 6000
MIN_PLAYER_TROPHIES = 5000
TARGET_BATTLES     = 50_000
MAX_CONCURRENT     = 15
BATCH_SIZE         = 50
LADDER_MODES       = {"Ladder", "Ranked", "ladder"}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(DATA_DIR / "crawler.log", encoding="utf-8"),
    ],
)
log = logging.getLogger(__name__)


# ── Normalização de batalha ───────────────────────────────────────────────────

def _avg_elixir(cards: list[dict]) -> float:
    costs = [c["elixirCost"] for c in cards if c.get("elixirCost", 0) > 0]
    return round(sum(costs) / len(costs), 3) if costs else 0.0


def normalize_battle(raw: dict) -> dict | None:
    mode = raw.get("gameMode", {}).get("name", "")
    if mode not in LADDER_MODES:
        return None

    team = raw.get("team", [])
    opp  = raw.get("opponent", [])
    if not team or not opp:
        return None

    t, o = team[0], opp[0]
    t_crowns, o_crowns = t.get("crowns", 0), o.get("crowns", 0)
    if t_crowns == o_crowns:
        return None

    t_cards, o_cards = t.get("cards", []), o.get("cards", [])
    if len(t_cards) < 8 or len(o_cards) < 8:
        return None

    winner, loser = (t, o) if t_crowns > o_crowns else (o, t)
    w_cards = winner.get("cards", [])
    l_cards = loser.get("cards", [])

    return {
        "battle_time":              raw.get("battleTime", ""),
        "arena_id":                 raw.get("arena", {}).get("id"),
        "arena_name":               raw.get("arena", {}).get("name", ""),
        "game_mode":                mode,
        "winner_tag":               winner.get("tag", ""),
        "winner_starting_trophies": winner.get("startingTrophies", 0),
        "winner_trophy_change":     winner.get("trophyChange", 0),
        "winner_crowns":            winner.get("crowns", 0),
        "winner_deck":              [str(c["id"]) for c in w_cards],
        "winner_deck_names":        [c["name"] for c in w_cards],
        "winner_elixir_avg":        _avg_elixir(w_cards),
        "winner_card_levels":       [c.get("level", 0) for c in w_cards],
        "loser_tag":                loser.get("tag", ""),
        "loser_starting_trophies":  loser.get("startingTrophies", 0),
        "loser_crowns":             loser.get("crowns", 0),
        "loser_deck":               [str(c["id"]) for c in l_cards],
        "loser_deck_names":         [c["name"] for c in l_cards],
        "loser_elixir_avg":         _avg_elixir(l_cards),
        "loser_card_levels":        [c.get("level", 0) for c in l_cards],
    }


# ── Normalização de perfil ────────────────────────────────────────────────────

def normalize_player(raw: dict) -> dict:
    """Snapshot do perfil do jogador com todos os campos analíticos."""
    pol = raw.get("lastPathOfLegendSeasonResult", {}) or {}
    best_pol = raw.get("bestPathOfLegendSeasonResult", {}) or {}
    league = raw.get("leagueStatistics", {}) or {}
    curr_season = league.get("currentSeason", {}) or {}

    cards = raw.get("cards", [])
    current_deck = raw.get("currentDeck", [])

    return {
        "collected_at":       datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.000Z"),
        "tag":                raw.get("tag", ""),
        "name":               raw.get("name", ""),
        "exp_level":          raw.get("expLevel", 0),
        "trophies":           raw.get("trophies", 0),
        "best_trophies":      raw.get("bestTrophies", 0),
        "wins":               raw.get("wins", 0),
        "losses":             raw.get("losses", 0),
        "battle_count":       raw.get("battleCount", 0),
        "three_crown_wins":   raw.get("threeCrownWins", 0),
        "challenge_max_wins": raw.get("challengeMaxWins", 0),
        "challenge_cards_won":raw.get("challengeCardsWon", 0),
        "tournament_battle_count": raw.get("tournamentBattleCount", 0),
        "war_day_wins":       raw.get("warDayWins", 0),
        "total_donations":    raw.get("totalDonations", 0),
        "star_points":        raw.get("starPoints", 0),
        "arena_id":           raw.get("arena", {}).get("id"),
        "arena_name":         raw.get("arena", {}).get("name", ""),
        "clan_tag":           raw.get("clan", {}).get("tag", "") if raw.get("clan") else "",
        "clan_name":          raw.get("clan", {}).get("name", "") if raw.get("clan") else "",
        # Path of Legend
        "pol_last_league":    pol.get("leagueNumber", 0),
        "pol_best_league":    best_pol.get("leagueNumber", 0),
        "pol_best_trophies":  best_pol.get("trophies", 0),
        # Season trophies
        "season_trophies":    curr_season.get("trophies", 0),
        "season_best":        curr_season.get("bestTrophies", 0),
        # Contagens de cartas por nível (quantas cartas maxadas tem)
        "cards_total":        len(cards),
        "cards_maxed":        sum(1 for c in cards if c.get("level") == c.get("maxLevel")),
        "favourite_card_id":  str(raw.get("currentFavouriteCard", {}).get("id", "")) if raw.get("currentFavouriteCard") else "",
        "favourite_card_name":raw.get("currentFavouriteCard", {}).get("name", "") if raw.get("currentFavouriteCard") else "",
        # Deck atual (para meta em tempo real)
        "current_deck_ids":   [str(c["id"]) for c in current_deck],
        "current_deck_names": [c.get("name", "") for c in current_deck],
        "current_deck_elixir":_avg_elixir(current_deck),
    }


def normalize_current_deck(player_tag: str, raw_player: dict) -> dict | None:
    """Record do deck atual do jogador — base do meta em tempo real."""
    current_deck = raw_player.get("currentDeck", [])
    if len(current_deck) < 8:
        return None

    return {
        "collected_at": datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.000Z"),
        "player_tag":   player_tag,
        "trophies":     raw_player.get("trophies", 0),
        "arena_name":   raw_player.get("arena", {}).get("name", ""),
        "deck_ids":     [str(c["id"]) for c in current_deck],
        "deck_names":   [c.get("name", "") for c in current_deck],
        "deck_elixir":  _avg_elixir(current_deck),
        "pol_league":   (raw_player.get("lastPathOfLegendSeasonResult", {}) or {}).get("leagueNumber", 0),
    }


# ── DB helpers ───────────────────────────────────────────────────────────────

def _db_engine():
    """Retorna engine SQLAlchemy se DATABASE_URL configurado, senão None."""
    try:
        from db.database import engine, is_db_available
        if is_db_available():
            return engine
    except Exception:
        pass
    return None


def _parse_battle_time(s: str) -> datetime:
    try:
        return datetime.strptime(s, "%Y%m%dT%H%M%S.%fZ")
    except ValueError:
        return datetime.strptime(s[:15], "%Y%m%dT%H%M%S")


def db_insert_battles(records: list[dict]) -> int:
    """Insere batalhas no banco; retorna quantidade inserida (0 se DB indisponível)."""
    eng = _db_engine()
    if eng is None or not records:
        return 0
    from db.models import Battle
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    rows = []
    for r in records:
        try:
            rows.append({
                "battle_time":               _parse_battle_time(r["battle_time"]),
                "arena_id":                  r.get("arena_id"),
                "arena_name":                r.get("arena_name", ""),
                "game_mode":                 r.get("game_mode", ""),
                "winner_tag":                r.get("winner_tag", ""),
                "winner_starting_trophies":  r.get("winner_starting_trophies"),
                "winner_trophy_change":      r.get("winner_trophy_change"),
                "winner_crowns":             r.get("winner_crowns"),
                "winner_deck":               r.get("winner_deck"),
                "winner_deck_names":         r.get("winner_deck_names"),
                "winner_elixir_avg":         r.get("winner_elixir_avg"),
                "winner_card_levels":        r.get("winner_card_levels"),
                "loser_tag":                 r.get("loser_tag", ""),
                "loser_starting_trophies":   r.get("loser_starting_trophies"),
                "loser_crowns":              r.get("loser_crowns"),
                "loser_deck":                r.get("loser_deck"),
                "loser_deck_names":          r.get("loser_deck_names"),
                "loser_elixir_avg":          r.get("loser_elixir_avg"),
                "loser_card_levels":         r.get("loser_card_levels"),
            })
        except Exception:
            continue

    if not rows:
        return 0
    stmt = pg_insert(Battle.__table__).values(rows).on_conflict_do_nothing(
        index_elements=["battle_time", "winner_tag"]
    )
    with eng.begin() as conn:
        result = conn.execute(stmt)
    return result.rowcount


def db_insert_players(records: list[dict]) -> int:
    """Insere snapshots de jogadores no banco."""
    eng = _db_engine()
    if eng is None or not records:
        return 0
    from db.models import Player
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    rows = []
    for r in records:
        try:
            rows.append({
                "collected_at":       _parse_battle_time(r.get("collected_at", "")),
                "tag":                r.get("tag", ""),
                "name":               r.get("name", ""),
                "trophies":           r.get("trophies"),
                "exp_level":          r.get("exp_level"),
                "wins":               r.get("wins"),
                "losses":             r.get("losses"),
                "battle_count":       r.get("battle_count"),
                "arena_id":           r.get("arena_id"),
                "arena_name":         r.get("arena_name", ""),
                "clan_tag":           r.get("clan_tag", ""),
                "clan_name":          r.get("clan_name", ""),
                "current_deck_ids":   r.get("current_deck_ids"),
                "current_deck_names": r.get("current_deck_names"),
                "cards":              None,
            })
        except Exception:
            continue

    if not rows:
        return 0
    stmt = pg_insert(Player.__table__).values(rows).on_conflict_do_nothing(
        index_elements=["tag", "collected_at"]
    )
    with eng.begin() as conn:
        result = conn.execute(stmt)
    return result.rowcount


# ── Persistência ──────────────────────────────────────────────────────────────

def load_visited() -> set[str]:
    if not VISITED_FILE.exists():
        return set()
    return set(VISITED_FILE.read_text(encoding="utf-8").splitlines())


def save_visited(visited: set[str]) -> None:
    VISITED_FILE.write_text("\n".join(visited), encoding="utf-8")


def count_lines(path: Path) -> int:
    if not path.exists():
        return 0
    with path.open(encoding="utf-8") as f:
        return sum(1 for _ in f)


def append_records(path: Path, records: list[dict]) -> None:
    with path.open("a", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


# ── Seed de clãs ─────────────────────────────────────────────────────────────

async def collect_seeds(client: RoyaleClient) -> list[str]:
    seed_tags: list[str] = []
    seen_clans: set[str] = set()

    for loc_id in SEED_LOCATION_IDS:
        try:
            clans = await client.search_clans(location_id=loc_id, min_trophies=MIN_CLAN_TROPHIES, limit=50)
        except RoyaleAPIError as e:
            log.warning(f"Erro clãs (loc={loc_id}): {e}")
            continue

        for clan in clans:
            tag = clan["tag"]
            if tag in seen_clans:
                continue
            seen_clans.add(tag)
            try:
                members = await client.get_clan_members(tag)
                tags = [m["tag"] for m in members if m.get("trophies", 0) >= MIN_PLAYER_TROPHIES]
                seed_tags.extend(tags)
            except RoyaleAPIError:
                pass
        await asyncio.sleep(0.5)

    unique = list(dict.fromkeys(seed_tags))
    log.info(f"Seeds: {len(unique)} jogadores únicos")
    return unique


# ── Processamento de um jogador ───────────────────────────────────────────────

async def process_player(
    client: RoyaleClient,
    tag: str,
    semaphore: asyncio.Semaphore,
) -> tuple[list[dict], list[dict], list[dict], list[str]]:
    """
    Retorna: (battles, player_snapshots, current_decks, opponent_tags)
    """
    async with semaphore:
        try:
            profile     = await client.get_player(tag)
            raw_battles = await client.get_battle_log(tag)
        except (NotFoundError, RoyaleAPIError):
            return [], [], [], []

    battles, opp_tags = [], []
    for raw in raw_battles:
        record = normalize_battle(raw)
        if record is None:
            continue
        battles.append(record)
        opp = record["loser_tag"] if record["winner_tag"] == tag else record["winner_tag"]
        if opp:
            opp_tags.append(opp)

    player_snap = [normalize_player(profile)]
    deck_snap   = []
    deck_record = normalize_current_deck(tag, profile)
    if deck_record:
        deck_snap.append(deck_record)

    return battles, player_snap, deck_snap, opp_tags


# ── BFS principal ─────────────────────────────────────────────────────────────

async def run_crawler(target: int = TARGET_BATTLES) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    visited       = load_visited()
    total_battles = count_lines(BATTLES_FILE)
    total_players = count_lines(PLAYERS_FILE)
    total_decks   = count_lines(DECKS_FILE)

    log.info(
        f"Retomando: {total_battles:,} batalhas | "
        f"{total_players:,} perfis | {total_decks:,} decks | "
        f"{len(visited):,} visitados"
    )

    async with RoyaleClient() as client:
        log.info("Coletando seeds...")
        seeds = await collect_seeds(client)
        queue: deque[str] = deque(t for t in seeds if t not in visited)
        log.info(f"Fila inicial: {len(queue):,}")

        semaphore  = asyncio.Semaphore(MAX_CONCURRENT)
        start_time = time.time()

        while queue and total_battles < target:
            batch = []
            while queue and len(batch) < BATCH_SIZE:
                t = queue.popleft()
                if t not in visited:
                    batch.append(t)
                    visited.add(t)
            if not batch:
                break

            tasks   = [process_player(client, t, semaphore) for t in batch]
            results = await asyncio.gather(*tasks)

            b_batch, p_batch, d_batch, new_tags_list = [], [], [], set()
            seen_battle_keys = set()

            for battles, players, decks, opp_tags in results:
                for b in battles:
                    key = f"{b['winner_tag']}|{b['battle_time']}"
                    if key not in seen_battle_keys:
                        seen_battle_keys.add(key)
                        b_batch.append(b)
                p_batch.extend(players)
                d_batch.extend(decks)
                for t in opp_tags:
                    if t not in visited:
                        new_tags_list.add(t)

            # grava no banco se disponível, senão NDJSON
            if db_insert_battles(b_batch) == 0:
                append_records(BATTLES_FILE, b_batch)
            if db_insert_players(p_batch) == 0:
                append_records(PLAYERS_FILE, p_batch)
            append_records(DECKS_FILE, d_batch)

            total_battles += len(b_batch)
            total_players += len(p_batch)
            total_decks   += len(d_batch)

            save_visited(visited)
            for t in new_tags_list:
                queue.append(t)

            elapsed = time.time() - start_time
            rate    = total_battles / elapsed * 60 if elapsed > 0 else 0
            log.info(
                f"Batalhas: {total_battles:>7,}/{target:,} | "
                f"Perfis: {total_players:>6,} | "
                f"Decks: {total_decks:>6,} | "
                f"Fila: {len(queue):>6,} | "
                f"{rate:.0f} bat/min"
            )

    log.info(f"Crawler finalizado. Batalhas: {total_battles:,} | Perfis: {total_players:,}")


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    target = int(sys.argv[1]) if len(sys.argv) > 1 else TARGET_BATTLES
    asyncio.run(run_crawler(target=target))
