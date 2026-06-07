import os
import asyncio
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from dotenv import load_dotenv

from pathlib import Path
load_dotenv(Path(__file__).parent.parent / ".env", override=True)

BASE_URL = os.getenv("ROYALE_API_BASE_URL", "https://api.clashroyale.com/v1")

# Supercell silver tier: 30 req/s — usamos 25 para folga
_RATE_LIMIT = 25
_semaphore = asyncio.Semaphore(_RATE_LIMIT)


def _format_tag(tag: str) -> str:
    """Normaliza tag: remove '#' e converte para maiúsculas."""
    return tag.lstrip("#").upper()


class RoyaleAPIError(Exception):
    def __init__(self, status: int, message: str):
        self.status = status
        super().__init__(f"[HTTP {status}] {message}")


class RateLimitError(RoyaleAPIError):
    pass


class NotFoundError(RoyaleAPIError):
    pass


class RoyaleClient:
    def __init__(self):
        token = os.getenv("ROYALE_API_TOKEN", "")
        self._client = httpx.AsyncClient(
            base_url=BASE_URL,
            headers={"Authorization": f"Bearer {token}"},
            timeout=10.0,
        )

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        await self._client.aclose()

    @retry(
        retry=retry_if_exception_type(RateLimitError),
        wait=wait_exponential(multiplier=1, min=2, max=30),
        stop=stop_after_attempt(5),
    )
    async def _get(self, path: str, **params) -> dict:
        async with _semaphore:
            resp = await self._client.get(path, params=params)

        if resp.status_code == 200:
            return resp.json()
        if resp.status_code == 404:
            raise NotFoundError(404, f"Not found: {path}")
        if resp.status_code == 429:
            raise RateLimitError(429, "Rate limit hit — retrying...")
        raise RoyaleAPIError(resp.status_code, resp.text)

    # ── Player endpoints ──────────────────────────────────────────────────────

    async def get_player(self, tag: str) -> dict:
        return await self._get(f"/players/%23{_format_tag(tag)}")

    async def get_battle_log(self, tag: str) -> list[dict]:
        data = await self._get(f"/players/%23{_format_tag(tag)}/battlelog")
        return data if isinstance(data, list) else data.get("items", [])

    async def get_upcoming_chests(self, tag: str) -> dict:
        return await self._get(f"/players/%23{_format_tag(tag)}/upcomingchests")

    # ── Cards ─────────────────────────────────────────────────────────────────

    async def get_all_cards(self) -> list[dict]:
        data = await self._get("/cards")
        return data.get("items", [])

    # ── Rankings ──────────────────────────────────────────────────────────────

    async def get_top_players(self, location_id: int = 57000038, limit: int = 1000) -> list[dict]:
        """Rankings de jogadores por localização (pode retornar vazio em alguns países)."""
        data = await self._get(f"/locations/{location_id}/rankings/players", limit=limit)
        return data.get("items", [])

    async def get_path_of_legends_rankings(self, location_id: int | str = "global", limit: int = 200) -> list[dict]:
        """
        Top jogadores do Path of Legends por país ou globalmente.
        Use location_id='global' para ranking mundial (retorna até 200).
        IDs úteis: 57000038=Brasil, 57000114=Coreia do Sul, 57000166=Índia.
        """
        data = await self._get(f"/locations/{location_id}/pathoflegend/players", limit=limit)
        return data.get("items", [])

    async def get_top_clans(self, location_id: int = 57000038, limit: int = 200) -> list[dict]:
        data = await self._get(f"/locations/{location_id}/rankings/clans", limit=limit)
        return data.get("items", [])

    # ── Clans ─────────────────────────────────────────────────────────────────

    async def search_clans(
        self,
        name: str | None = None,
        location_id: int | None = None,
        min_trophies: int | None = None,
        limit: int = 200,
    ) -> list[dict]:
        """Busca clãs por nome, localização e requisito mínimo de trofeus."""
        params: dict = {"limit": limit}
        if name:
            params["name"] = name
        if location_id:
            params["locationId"] = location_id
        if min_trophies:
            params["minScore"] = min_trophies
        data = await self._get("/clans", **params)
        return data.get("items", [])

    async def get_clan(self, tag: str) -> dict:
        return await self._get(f"/clans/%23{_format_tag(tag)}")

    async def get_clan_members(self, tag: str) -> list[dict]:
        data = await self._get(f"/clans/%23{_format_tag(tag)}/members")
        return data.get("items", [])

    async def get_clan_war_log(self, tag: str) -> list[dict]:
        data = await self._get(f"/clans/%23{_format_tag(tag)}/warlog")
        return data.get("items", [])

    # ── Locations ─────────────────────────────────────────────────────────────

    async def get_locations(self) -> list[dict]:
        data = await self._get("/locations")
        return data.get("items", [])
