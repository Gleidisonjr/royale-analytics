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
import random
import sys
import time
import urllib.parse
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

ROYALE_TOKEN    = os.getenv("ROYALE_API_TOKEN", "")
GH_TOKEN        = os.getenv("GH_PAT", "")
GH_REPO         = os.getenv("GITHUB_ARCHIVE_REPO", "Gleidisonjr/royale-analytics-data")
# A chave da API é presa a um IP. O proxy da RoyaleAPI tem IP fixo (45.79.218.79) e repassa as chamadas,
# o que permite rodar no GitHub Actions. Para chamar a API direto, defina ROYALE_BASE_URL.
ROYALE_BASE     = os.getenv("ROYALE_BASE_URL", "https://proxy.royaleapi.dev/v1").rstrip("/")
GH_API          = "https://api.github.com"

PLAYERS_PER_RUN = int(os.getenv("PLAYERS_PER_RUN", "400"))
MAX_CONCURRENT  = int(os.getenv("MAX_CONCURRENT", "20"))
MAX_VISITED     = int(os.getenv("MAX_VISITED", "300000"))
MAX_FRONTEIRA   = 200_000
MIN_TROPHIES    = 5_000      # só vale para a escada de troféus; o modo ranqueado usa outra pontuação
FALHA_MAXIMA    = 0.20       # acima disto a rodada termina com erro, para o GitHub avisar
STATE_PATH      = "data/crawler_state.json"

LADDER_MODES = {"Ladder", "Ranked", "ladder", "Ranked1v1_NewArena"}

SEED_LOCATIONS = [
    57000038, 57000233, 57000105, 57000069,
    57000083, 57000114, 57000166, 57000252,
    57000007, 57000168, 57000214, 57000099,
]

# Sementes extras, opcionais, pela variável de ambiente SEED_TAGS (tags separadas por vírgula)
SEED_TAGS = [t.strip() for t in os.getenv("SEED_TAGS", "").split(",") if t.strip()]


class FalhaAPI(Exception):
    """A API não respondeu com sucesso depois das tentativas."""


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

    # A lista está em ordem de visita: ao cortar, saem os mais antigos, que podem ser revisitados
    if len(state["visited"]) > MAX_VISITED:
        keep = MAX_VISITED // 2
        log.info("Truncando visited: %d → %d", len(state["visited"]), keep)
        state["visited"] = state["visited"][-keep:]
    if len(state["frontier"]) > MAX_FRONTEIRA:
        log.info("Reduzindo a fronteira por sorteio: %d → %d", len(state["frontier"]), MAX_FRONTEIRA)
        state["frontier"] = random.sample(state["frontier"], MAX_FRONTEIRA)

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

def chave(b: dict) -> str:
    """Identifica uma batalha. A mesma partida aparece no histórico dos dois jogadores."""
    return f"{b['winner_tag']}|{b['loser_tag']}|{b['battle_time']}"


def caminho_da_rodada(agora: datetime, rodada: int) -> str:
    return f"data/battles/{agora:%Y/%m/%d}/coleta_{agora:%Y%m%dT%H%M%S}_r{rodada:05d}.ndjson.gz"


def push_battles(battles: list[dict], rodada: int) -> int:
    """Grava as batalhas da rodada em um arquivo novo. Nunca relê nem regrava arquivo antigo:
    repetições entre rodadas são removidas na carga, e o histórico do repositório não incha."""
    if not battles:
        return 0
    agora = datetime.now(timezone.utc)
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0) as gz:
        for b in sorted(battles, key=lambda x: x["battle_time"]):
            gz.write(json.dumps(b, ensure_ascii=False).encode() + b"\n")
    caminho = caminho_da_rodada(agora, rodada)
    gh_put_file(caminho, buf.getvalue(), f"coleta: rodada {rodada}, {len(battles)} batalhas ({len(buf.getvalue()) // 1024} KB)")
    log.info("%s  %d batalhas  %d KB", caminho.split("/")[-1], len(battles), len(buf.getvalue()) // 1024)
    return len(battles)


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
                raise FalhaAPI(f"HTTP {r.status_code} em {path}")   # 403 e afins: chave ou IP recusados
        raise FalhaAPI(f"sem resposta em {path}")

    async def get_battle_log(self, tag: str) -> list[dict]:
        enc  = urllib.parse.quote(tag, safe="")
        data = await self._get(f"/players/{enc}/battlelog")
        return data if isinstance(data, list) else []

    async def get_rankings(self, location: int | str, limit: int = 200) -> list[str]:
        """Junta os dois rankings (modo ranqueado e escada de troféus), para a coleta cobrir os dois modos."""
        tags: list[str] = []
        for endpoint in (
            f"/locations/{location}/pathoflegend/players",
            f"/locations/{location}/rankings/players",
        ):
            try:
                data = await self._get(endpoint, params={"limit": limit})
            except FalhaAPI as erro:
                log.warning("Ranking indisponível: %s", erro)
                continue
            if data and isinstance(data, dict) and data.get("items"):
                tags.extend(p["tag"] for p in data["items"])
        return tags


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
        if opp_tag and (b["game_mode"] != "Ladder" or opp_trophies >= MIN_TROPHIES):
            opp_tags.append(opp_tag)
    return battles, opp_tags


async def process_player(client: RoyaleClient, tag: str) -> tuple[list[dict], list[str]]:
    """Coleta batalhas de um jogador via API direta."""
    raw_battles = await client.get_battle_log(tag)
    return process_raw_battles(tag, raw_battles)


async def run_crawler() -> int:
    if not ROYALE_TOKEN or not GH_TOKEN:
        log.error("Defina ROYALE_API_TOKEN e GH_PAT.")
        return 1
    log.info("=" * 60)
    log.info("  Royale Analytics, coleta")
    log.info("=" * 60)

    state    = load_state()
    visited  = dict.fromkeys(state.get("visited", []))     # dicionário preserva a ordem de visita
    frontier = list(dict.fromkeys(state.get("frontier", [])))
    rodada   = state.get("total_runs", 0) + 1

    async with RoyaleClient() as client:
        # Sementes novas em toda rodada, para a busca não se fechar em um grupo de jogadores
        seeds = [t for t in await collect_seeds(client) if t not in visited]
        log.info("Sementes novas: %d | fronteira: %d", len(seeds), len(frontier))

        # Metade da rodada vem das sementes, o resto é sorteado da fronteira (a fila pura privilegia quem entrou antes)
        random.shuffle(seeds)
        batch = seeds[: PLAYERS_PER_RUN // 2]
        escolhidos = set(batch)
        resto = [t for t in frontier if t not in visited and t not in escolhidos]
        sorteio = random.sample(resto, min(len(resto), PLAYERS_PER_RUN - len(batch)))
        batch += sorteio
        escolhidos.update(sorteio)
        frontier = [t for t in resto if t not in escolhidos] + [t for t in seeds if t not in escolhidos]

        log.info("Processando %d jogadores | fronteira restante: %d", len(batch), len(frontier))

        all_battles: list[dict] = []
        seen_keys:   set[str]   = set()
        na_fronteira = set(frontier)
        falhas: list[str] = []
        t0 = time.time()

        for i in range(0, len(batch), MAX_CONCURRENT):
            sub = batch[i:i + MAX_CONCURRENT]
            gathered = await asyncio.gather(*[process_player(client, t) for t in sub], return_exceptions=True)
            for tag, result in zip(sub, gathered):
                if isinstance(result, Exception):
                    falhas.append(tag)          # não marca como visitado: volta para a fronteira
                    continue
                visited[tag] = None
                battles, opp_tags = result
                for b in battles:
                    k = chave(b)
                    if k not in seen_keys:
                        seen_keys.add(k)
                        all_battles.append(b)
                for opp in opp_tags:
                    if opp not in visited and opp not in na_fronteira:
                        na_fronteira.add(opp)
                        frontier.append(opp)

            elapsed = time.time() - t0
            log.info(
                "[%4d/%4d] batalhas: %6d | fronteira: %6d | falhas: %d | %.0f bat/min",
                min(i + MAX_CONCURRENT, len(batch)), len(batch), len(all_battles), len(frontier), len(falhas),
                len(all_battles) / elapsed * 60 if elapsed > 0 else 0,
            )

    frontier += [t for t in falhas if t not in na_fronteira]

    log.info("Enviando %d batalhas para o GitHub...", len(all_battles))
    pushed = push_battles(all_battles, rodada)

    state["visited"]  = list(visited)
    state["frontier"] = frontier
    save_state(state, pushed)

    taxa_falha = len(falhas) / len(batch) if batch else 1.0
    log.info("=" * 60)
    log.info(
        "  Concluído em %.1fs: %d batalhas | %d visitados | %d na fronteira | %.0f%% de falhas",
        time.time() - t0, pushed, len(visited), len(frontier), taxa_falha * 100,
    )
    log.info("=" * 60)
    if pushed == 0 or taxa_falha > FALHA_MAXIMA:
        log.error("Rodada sem dados ou com falhas demais: terminando com erro para o GitHub avisar.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(run_crawler()))
