import asyncio
import os
import urllib.parse

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/internal", tags=["internal"])

ROYALE_TOKEN      = os.getenv("ROYALE_API_TOKEN", "")
CRAWLER_PROXY_KEY = os.getenv("CRAWLER_PROXY_KEY", "")
ROYALE_BASE       = "https://api.clashroyale.com/v1"
MAX_TAGS          = 50


class BattlelogRequest(BaseModel):
    tags: list[str]
    key: str


@router.post("/proxy/battlelogs")
async def proxy_battlelogs(req: BattlelogRequest):
    if not CRAWLER_PROXY_KEY or req.key != CRAWLER_PROXY_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not ROYALE_TOKEN:
        raise HTTPException(status_code=503, detail="ROYALE_API_TOKEN não configurado")
    if len(req.tags) > MAX_TAGS:
        raise HTTPException(status_code=400, detail=f"Máximo {MAX_TAGS} tags por request")

    sem = asyncio.Semaphore(10)

    async def fetch_one(client: httpx.AsyncClient, tag: str) -> tuple[str, list]:
        enc = urllib.parse.quote(tag, safe="")
        async with sem:
            try:
                r = await client.get(f"/players/{enc}/battlelog")
                if r.status_code == 200:
                    data = r.json()
                    return tag, data if isinstance(data, list) else []
            except Exception:
                pass
        return tag, []

    async with httpx.AsyncClient(
        base_url=ROYALE_BASE,
        headers={"Authorization": f"Bearer {ROYALE_TOKEN}"},
        timeout=httpx.Timeout(30.0),
        follow_redirects=True,
    ) as client:
        pairs = await asyncio.gather(*[fetch_one(client, t) for t in req.tags])

    return {"results": dict(pairs)}
