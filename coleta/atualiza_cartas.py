"""Atualiza a tabela de referência das cartas (nome, elixir, raridade e ícone) a partir da API oficial.

Uso:  ROYALE_API_TOKEN=... python coleta/atualiza_cartas.py
Se a API não responder, a tabela atual é mantida.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import requests

DESTINO = Path(__file__).resolve().parent.parent / "pipeline" / "cartas_referencia.json"
BASE = os.getenv("ROYALE_BASE_URL", "https://proxy.royaleapi.dev/v1").rstrip("/")


def converter(resposta: dict) -> dict:
    """Do formato da API para o formato da tabela: uma entrada por id de carta."""
    cartas = {}
    for item in resposta.get("items", []):
        cartas[str(item["id"])] = {
            "name": item["name"],
            "elixirCost": item.get("elixirCost"),
            "rarity": item.get("rarity"),
            "maxLevel": item.get("maxLevel"),
            "iconUrl": (item.get("iconUrls") or {}).get("medium"),
        }
    return cartas


def main() -> int:
    token = os.getenv("ROYALE_API_TOKEN")
    if not token:
        print("ROYALE_API_TOKEN ausente; tabela mantida.")
        return 0
    try:
        r = requests.get(f"{BASE}/cards", headers={"Authorization": f"Bearer {token}"}, timeout=30)
        r.raise_for_status()
        novas = converter(r.json())
    except Exception as erro:  # a atualização do painel não pode parar por causa disto
        print(f"API indisponível ({erro}); tabela mantida.")
        return 0
    if len(novas) < 100:
        print(f"Resposta com só {len(novas)} cartas; tabela mantida.")
        return 0
    atuais = json.loads(DESTINO.read_text(encoding="utf-8"))
    atuais.update(novas)
    DESTINO.write_text(json.dumps(dict(sorted(atuais.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(novas)} cartas da API; {len(atuais)} na tabela.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
