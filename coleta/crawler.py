#!/usr/bin/env python3
"""
Crawler autônomo para GitHub Actions — sem banco de dados.

Coleta batalhas da API Supercell via BFS e arquiva diretamente no
repositório royale-analytics-data. Estado BFS em data/crawler_state.json
do mesmo repositório.

Secrets necessários no GitHub:
  ROYALE_API_TOKEN     — Bearer token da Supercell API
  GH_PAT               — Personal Access Token (write ao data repo)

Env vars opcionais:
  GITHUB_ARCHIVE_REPO  — padrão "Gleidisonjr/royale-analytics-data"
  PLAYERS_PER_RUN      — jogadores expandidos por execução (padrão: 400)
  MAX_CONCURRENT       — requests paralelos à Supercell API (padrão: 20)
  MAX_VISITED          — tamanho máximo do set visited antes de truncar (padrão: 300000)
"""
from __future__ import annotations

import asyncio
import base64
import gzip
import io
import json
import logging
import os
import time
import urllib.parse
from collections import deque
from datetime import datetime, timezone

import httpx
import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# ── Config ─────────────────────────────────────────────────────────────────────

ROYALE_TOKEN    = os.environ["ROYALE_API_TOKEN"]
GH_TOKEN        = os.environ["GH_PAT"]
GH_REPO         = os.getenv("GITHUB_ARCHIVE_REPO", "Gleidisonjr/royale-analytics-data")
# A chave da API é presa a um IP. O proxy da RoyaleAPI tem IP fixo (45.79.218.79) e repassa as chamadas,
# o que permite rodar no GitHub Actions. Para chamar a API direto, defina ROYALE_BASE_URL.
ROYALE_BASE     = os.getenv("ROYALE_BASE_URL", "https://proxy.royaleapi.dev/v1").rstrip("/")
GH_API          = "https://api.github.com"

PLAYERS_PER_RUN = int(os.getenv("PLAYERS_PER_RUN", "400"))
MAX_CONCURRENT  = int(os.getenv("MAX_CONCURRENT", "20"))
MAX_VISITED     = int(os.getenv("MAX_VISITED", "300000"))
MIN_TROPHIES    = 5_000
STATE_PATH      = "data/crawler_state.json"

# Proxy Railway — usado quando GitHub Actions não tem IP whitelisted na Supercell API
PROXY_URL   = os.getenv("CRAWLER_PROXY_URL", "").rstrip("/")
PROXY_KEY   = os.getenv("CRAWLER_PROXY_KEY", "")
PROXY_BATCH = 50  # tags por chamada ao proxy

LADDER_MODES = {"Ladder", "Ranked", "ladder", "Ranked1v1_NewArena"}

SEED_LOCATIONS = [
    57000038, 57000233, 57000105, 57000069,
    57000083, 57000114, 57000166, 57000252,
    57000007, 57000168, 57000214, 57000099,
]

# Tags hardcoded usadas quando rankings retornam 403
_HARDCODED_SEEDS = ["#228U9ROCJG"]
SEED_TAGS = [
    t.strip()
    for t in os.getenv("SEED_TAGS", "").split(",")
    if t.strip()
] + _HARDCODED_SEEDS


# ── GitHub helpers (sync) ──────────────────────────────────────────────────────

def _gh_headers() -> dict:
    return {
        "Authorization": f"token {GH_TOKEN}",
        "Accept": "application/vnd.github.v3+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


def gh_get_file(path: str) -> tuple[bytes | None, str | None]:
    """
    Retorna (conteúdo_bytes, sha) via GitHub Contents API.
    Para arquivos > 1 MB, faz download pelo download_url.
    """
    r = requests.get(
        f"{GH_API}/repos/{GH_REPO}/contents/{path}",
        headers=_gh_headers(),
        timeout=15,
    )
    if r.status_code == 404:
        return None, None
    r.raise_for_status()
    meta = r.json()
    sha = meta.get("sha")

    # Arquivo pequeno: conteúdo inline em base64
    if meta.get("content") and meta.get("encoding") == "base64":
        content = base64.b64decode(meta["content"].replace("\n", ""))
        return content, sha

    # Arquivo grande: download pelo raw URL
    dl_url = meta.get("download_url")
    if dl_url:
        r2 = requests.get(
            dl_url,
            headers={"Authorization": f"token {GH_TOKEN}"},
            timeout=120,
        )
        r2.raise_for_status()
        return r2.content, sha

    return None, sha


def gh_put_file(path: str, content: bytes, message: str, sha: str | None = None) -> None:
    payload: dict = {
        "message": message,
        "content": base64.b64encode(content).decode("ascii"),
        "branch": "main",
    }
    if sha:
        payload["sha"] = sha

    for attempt in range(4):
        r = requests.put(
            f"{GH_API}/repos/{GH_REPO}/contents/{path}",
            headers=_gh_headers(),
            json=payload,
            timeout=120,
        )
        if r.status_code in (200, 201):
            return
        if r.status_code == 409:
            # Conflito de SHA: rebusca o SHA e tenta de novo
            _, new_sha = gh_get_file(path)
            if new_sha:
                payload["sha"] = new_sha
            time.sleep(2 ** attempt)
            continue
        if r.status_code == 422:
            # sha stale — força rebusca
            _, new_sha = gh_get_file(path)
            if new_sha:
                payload["sha"] = new_sha
            time.sleep(2)
            continue
        r.raise_for_status()

    raise RuntimeError(f"gh_put_file falhou após 4 tentativas: {path}")


# ── Estado BFS ─────────────────────────────────────────────────────────────────

def load_state() -> dict:
    raw, sha = gh_get_file(STATE_PATH)
    if raw is None:
        log.info("Estado não encontrado — iniciando BFS do zero")
        return {
            "visited": [], "frontier": [],
            "total_battles": 0, "total_runs": 0,
            "last_run_at": None, "last_run_battles": 0,
            "_sha": None,
        }
    state = json.loads(raw.decode("utf-8"))
    state["_sha"] = sha
    log.info(
        "Estado carregado: %d visitados | %d na fronteira | %d batalhas totais",
        len(state.get("visited", [])),
        len(state.get("frontier", [])),
        state.get("total_battles", 0),
    )
    return state


def save_state(state: dict, new_battles: int) -> None:
    sha = state.pop("_sha", None)
    state["total_runs"]      = state.get("total_runs", 0) + 1
    state["total_battles"]   = state.get("total_battles", 0) + new_battles
    state["last_run_at"]     = datetime.now(timezone.utc).isoformat()
    state["last_run_battles"] = new_battles

    # Trunca visited se muito grande — mantém os mais recentes
    if len(state["visited"]) > MAX_VISITED:
        keep = MAX_VISITED // 2
        log.info("Truncando visited: %d → %d", len(state["visited"]), keep)
        state["visited"] = state["visited"][-keep:]

    content = json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    run_n   = state["total_runs"]
    gh_put_file(
        STATE_PATH,
        content,
        f"state: run#{run_n} +{new_battles} batalhas · "
        f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} UTC",
        sha=sha,
    )
    log.info(
        "Estado salvo: %d visitados | %d na fronteira | run #%d",
        len(state["visited"]), len(state["frontier"]), run_n,
    )


# ── Arquivos de batalhas ────────────────────────────────────────────────────────

def _parse_battle_time(s: str) -> datetime:
    for fmt in ("%Y%m%dT%H%M%S.%fZ", "%Y%m%dT%H%M%SZ", "%Y-%m-%dT%H:%M:%S%z"):
        try:
            dt = datetime.strptime(s[:26], fmt[:len(s[:26])])
            return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt
        except ValueError:
            continue
    raise ValueError(f"Formato de battle_time desconhecido: {s!r}")


def _slot_tag(dt: datetime) -> str:
    h = dt.hour
    if h < 6:  return "T00"
    if h < 12: return "T06"
    if h < 18: return "T12"
    return "T18"


def _battle_path(dt: datetime) -> str:
    d = dt.date()
    return (
        f"data/battles/{d.year}/{d.month:02d}/{d.day:02d}/"
        f"battles_{d}_{_slot_tag(dt)}.ndjson.gz"
    )


def push_battles(battles: list[dict]) -> int:
    """
    Agrupa batalhas por slot de 6h, faz merge com arquivo existente
    no GitHub e envia. Retorna o número de batalhas realmente novas.
    """
    if not battles:
        return 0

    # Agrupa por caminho
    slots: dict[str, list[dict]] = {}
    for b in battles:
        try:
            dt   = _parse_battle_time(b["battle_time"])
            path = _battle_path(dt)
            slots.setdefault(path, []).append(b)
        except Exception:
            continue

    total_new = 0
    for path, new_battles in sorted(slots.items()):
        existing: dict[str, dict] = {}
        sha: str | None = None

        # Baixa arquivo existente (se houver)
        raw, sha = gh_get_file(path)
        if raw:
            try:
                with gzip.GzipFile(fileobj=io.BytesIO(raw)) as gz:
                    for line in gz:
                        line = line.strip()
                        if line:
                            b = json.loads(line)
                            key = f"{b['winner_tag']}|{b['battle_time']}"
                            existing[key] = b
            except Exception as exc:
                log.warning("Falha ao ler slot %s: %s — criando do zero", path, exc)
                existing = {}

        # Merge: só adiciona batalhas ainda não presentes
        added = 0
        for b in new_battles:
            key = f"{b['winner_tag']}|{b['battle_time']}"
            if key not in existing:
                existing[key] = b
                added += 1

        if added == 0:
            log.debug("Slot %s: 0 novas batalhas", path.split("/")[-1])
            continue

        # Serializa e envia
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9) as gz:
            for b in sorted(existing.values(), key=lambda x: x["battle_time"]):
                gz.write(json.dumps(b, ensure_ascii=False).encode() + b"\n")

        size_kb = len(buf.getvalue()) // 1024
        slot_name = path.split("/")[-1]
        try:
            gh_put_file(
                path,
                buf.getvalue(),
                f"battles: {slot_name} +{added} ({size_kb}KB)",
                sha=sha,
            )
            log.info("%-55s +%4d batalhas  %4d KB", slot_name, added, size_kb)
            total_new += added
        except Exception as exc:
            log.error("Falha ao enviar %s: %s", slot_name, exc)

    return total_new


# ── Normalização de batalha ────────────────────────────────────────────────────

def normalize_battle(raw: dict) -> dict | None:
    mode = raw.get("gameMode", {}).get("name", "")
    if mode not in LADDER_MODES:
        return None

    team = raw.get("team", [])
    opp  = raw.get("opponent", [])
    if not team or not opp:
        return None

    t, o         = team[0], opp[0]
    t_cr, o_cr   = t.get("crowns", 0), o.get("crowns", 0)
    if t_cr == o_cr:
        return None

    t_cards, o_cards = t.get("cards", []), o.get("cards", [])
    if len(t_cards) < 8 or len(o_cards) < 8:
        return None

    winner, loser = (t, o) if t_cr > o_cr else (o, t)
    w_cards       = winner.get("cards", [])
    l_cards       = loser.get("cards", [])

    def avg_elixir(cards: list) -> float:
        costs = [c["elixirCost"] for c in cards if c.get("elixirCost", 0) > 0]
        return round(sum(costs) / len(costs), 3) if costs else 0.0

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
        "winner_elixir_avg":        avg_elixir(w_cards),
        "winner_card_levels":       [c.get("level", 0) for c in w_cards],
        "loser_tag":                loser.get("tag", ""),
        "loser_starting_trophies":  loser.get("startingTrophies", 0),
        "loser_trophy_change":      loser.get("trophyChange", 0),
        "loser_crowns":             loser.get("crowns", 0),
        "loser_deck":               [str(c["id"]) for c in l_cards],
        "loser_deck_names":         [c["name"] for c in l_cards],
        "loser_elixir_avg":         avg_elixir(l_cards),
        "loser_card_levels":        [c.get("level", 0) for c in l_cards],
    }


# ── Client async da Supercell API ─────────────────────────────────────────────

class RoyaleClient:
    def __init__(self):
        self._client: httpx.AsyncClient | None = None
        self._sem    = asyncio.Semaphore(MAX_CONCURRENT)
        self._lock   = asyncio.Lock()
        self._last   = 0.0
        self._gap    = 1.0 / 8  # 8 req/s — conservador (limite real: 10/s)

    async def __aenter__(self) -> "RoyaleClient":
        self._client = httpx.AsyncClient(
            base_url=ROYALE_BASE,
            headers={"Authorization": f"Bearer {ROYALE_TOKEN}"},
            timeout=httpx.Timeout(30.0),
            follow_redirects=True,
        )
        return self

    async def __aexit__(self, *_):
        if self._client:
            await self._client.aclose()

    async def _get(self, path: str, params: dict | None = None) -> dict | list | None:
        async with self._sem:
            async with self._lock:
                now  = asyncio.get_event_loop().time()
                wait = self._gap - (now - self._last)
                if wait > 0:
                    await asyncio.sleep(wait)
                self._last = asyncio.get_event_loop().time()

            for attempt in range(3):
                try:
                    r = await self._client.get(path, params=params)
                except httpx.RequestError:
                    await asyncio.sleep(1)
                    continue
                if r.status_code == 200:
                    return r.json()
                if r.status_code == 404:
                    return None
                if r.status_code in (429, 503):
                    await asyncio.sleep(2 ** attempt)
                    continue
                if r.status_code >= 500:
                    await asyncio.sleep(1)
                    continue
                return None
        return None

    async def get_battle_log(self, tag: str) -> list[dict]:
        enc  = urllib.parse.quote(tag, safe="")
        data = await self._get(f"/players/{enc}/battlelog")
        return data if isinstance(data, list) else []

    async def get_rankings(self, location: int | str, limit: int = 200) -> list[str]:
        """Tenta PoL rankings, depois trophy ladder. Retorna lista de tags."""
        for endpoint in (
            f"/locations/{location}/pathoflegend/players",
            f"/locations/{location}/rankings/players",
        ):
            data = await self._get(endpoint, params={"limit": limit})
            if data and isinstance(data, dict) and data.get("items"):
                return [p["tag"] for p in data["items"]]
        return []


# ── BFS ────────────────────────────────────────────────────────────────────────

async def collect_seeds(client: RoyaleClient) -> list[str]:
    tags: list[str] = []

    # Global PoL
    global_tags = await client.get_rankings("global", limit=200)
    tags.extend(global_tags)
    log.info("Seeds PoL global: %d", len(global_tags))
    await asyncio.sleep(0.5)

    # Por país
    for loc in SEED_LOCATIONS:
        country_tags = await client.get_rankings(loc, limit=200)
        tags.extend(country_tags)
        await asyncio.sleep(0.3)

    # Fallback: seeds hardcoded quando rankings retornam 403
    if not tags:
        log.info("Rankings indisponíveis — usando %d seeds hardcoded", len(SEED_TAGS))
        tags.extend(SEED_TAGS)

    unique = list(dict.fromkeys(tags))
    log.info("Total seeds únicos: %d", len(unique))
    return unique


def process_raw_battles(tag: str, raw_battles: list) -> tuple[list[dict], list[str]]:
    """Normaliza batalhas brutas. Retorna (batalhas_normalizadas, tags_oponentes)."""
    battles:  list[dict] = []
    opp_tags: list[str]  = []
    for raw in raw_battles:
        b = normalize_battle(raw)
        if b is None:
            continue
        battles.append(b)
        if b["winner_tag"] == tag:
            opp_tag      = b["loser_tag"]
            opp_trophies = b.get("loser_starting_trophies", 0) or 0
        else:
            opp_tag      = b["winner_tag"]
            opp_trophies = b.get("winner_starting_trophies", 0) or 0
        if opp_tag and opp_trophies >= MIN_TROPHIES:
            opp_tags.append(opp_tag)
    return battles, opp_tags


async def process_player(client: RoyaleClient, tag: str) -> tuple[list[dict], list[str]]:
    """Coleta batalhas de um jogador via API direta."""
    raw_battles = await client.get_battle_log(tag)
    return process_raw_battles(tag, raw_battles)


def fetch_batch_via_proxy(tags: list[str]) -> dict[str, list]:
    """Busca battlelogs de vários jogadores via Railway proxy (sync)."""
    r = requests.post(
        f"{PROXY_URL}/internal/proxy/battlelogs",
        json={"tags": tags, "key": PROXY_KEY},
        timeout=120,
    )
    r.raise_for_status()
    return r.json()["results"]


async def run_crawler() -> None:
    log.info("=" * 60)
    log.info("  Royale Analytics — GitHub Actions Crawler")
    log.info("=" * 60)

    state    = load_state()
    visited  = set(state.get("visited", []))
    frontier = deque(state.get("frontier", []))

    async with RoyaleClient() as client:
        # Reabastece fronteira se vazia
        if len(frontier) < PLAYERS_PER_RUN:
            log.info("Fronteira baixa (%d) — coletando seeds...", len(frontier))
            seeds = await collect_seeds(client)
            for t in seeds:
                if t not in visited:
                    frontier.append(t)
            log.info("Fronteira atualizada: %d jogadores", len(frontier))

        # Seleciona batch desta execução
        batch: list[str] = []
        while frontier and len(batch) < PLAYERS_PER_RUN:
            tag = frontier.popleft()
            if tag not in visited:
                batch.append(tag)
                visited.add(tag)

        log.info("Processando %d jogadores | fronteira restante: %d", len(batch), len(frontier))

        all_battles: list[dict] = []
        seen_keys:   set[str]   = set()
        t0 = time.time()

        use_proxy = bool(PROXY_URL and PROXY_KEY)
        if use_proxy:
            log.info("Modo proxy Railway ativado: %s", PROXY_URL)

        for i in range(0, len(batch), MAX_CONCURRENT):
            sub = batch[i:i + MAX_CONCURRENT]

            if use_proxy:
                # Chama Railway proxy em sub-batches de PROXY_BATCH
                sub_results: list[tuple[str, list[dict], list[str]]] = []
                for j in range(0, len(sub), PROXY_BATCH):
                    chunk = sub[j:j + PROXY_BATCH]
                    try:
                        raw_map = await asyncio.to_thread(fetch_batch_via_proxy, chunk)
                        for tag in chunk:
                            battles, opp_tags = process_raw_battles(tag, raw_map.get(tag, []))
                            sub_results.append((tag, battles, opp_tags))
                    except Exception as exc:
                        log.warning("Proxy falhou para chunk: %s", exc)
                        for tag in chunk:
                            sub_results.append((tag, [], []))
            else:
                # API direta
                gathered = await asyncio.gather(
                    *[process_player(client, t) for t in sub],
                    return_exceptions=True,
                )
                sub_results = [
                    (tag, *result) if not isinstance(result, Exception) else (tag, [], [])
                    for tag, result in zip(sub, gathered)
                ]

            for tag, battles, opp_tags in sub_results:
                for b in battles:
                    key = f"{b['winner_tag']}|{b['battle_time']}"
                    if key not in seen_keys:
                        seen_keys.add(key)
                        all_battles.append(b)
                for opp in opp_tags:
                    if opp not in visited:
                        frontier.append(opp)

            elapsed = time.time() - t0
            rate    = len(all_battles) / elapsed * 60 if elapsed > 0 else 0
            log.info(
                "[%3d/%3d] bat: %5d | fila: %5d | %.0f bat/min",
                min(i + MAX_CONCURRENT, len(batch)), len(batch),
                len(all_battles), len(frontier), rate,
            )

    # Push para GitHub
    log.info("Enviando %d batalhas únicas para o GitHub...", len(all_battles))
    pushed = push_battles(all_battles)
    log.info("Batalhas novas salvas: %d", pushed)

    # Salva estado atualizado
    state["visited"]  = list(visited)
    state["frontier"] = list(frontier)
    save_state(state, pushed)

    elapsed_total = time.time() - t0
    log.info("=" * 60)
    log.info(
        "  Concluído em %.1fs: %d novas batalhas | %d visitados | %d na fronteira",
        elapsed_total, pushed, len(visited), len(frontier),
    )
    log.info("=" * 60)


if __name__ == "__main__":
    asyncio.run(run_crawler())
