"""Roda as consultas de analises/ no banco e grava o arquivo que o site lê.

Uso:  python pipeline/exporta.py                       (lê royale.duckdb, grava site/dados.json)
      python pipeline/exporta.py --banco /tmp/t.duckdb --saida /tmp/dados.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import duckdb

RAIZ = Path(__file__).resolve().parent.parent
FAIXAS = ["Até 10k", "10-12k", "12-13k", "13-14k", "14k+", "Ranqueada"]
MINIMO_DE_USOS_JUNTAS = 2000


def consulta(con: duckdb.DuckDBPyConnection, nome: str) -> list[dict]:
    rel = con.sql((RAIZ / "analises" / f"{nome}.sql").read_text(encoding="utf-8"))
    colunas = rel.columns
    return [dict(zip(colunas, linha)) for linha in rel.fetchall()]


def montar(banco: Path) -> dict:
    con = duckdb.connect(str(banco), read_only=True)
    resumo = consulta(con, "01_resumo")[0]
    volume = consulta(con, "02_volume")
    uso = consulta(con, "03_cartas")
    semanas = consulta(con, "04_semanas")
    confrontos = consulta(con, "05_confrontos")
    pares = consulta(con, "06_pares")
    niveis = consulta(con, "07_niveis")
    elixir = consulta(con, "08_elixir")
    decks = consulta(con, "09_decks")
    concentracao = consulta(con, "10_concentracao")[0]
    piso = consulta(con, "11_piso")[0]
    qualidade = consulta(con, "12_qualidade")[0]
    con.close()

    referencia = {c["name"]: c for c in json.loads((RAIZ / "pipeline" / "cartas_referencia.json").read_text(encoding="utf-8")).values()}
    nomes = sorted({l["carta"] for l in uso})
    ic = {n: i for i, n in enumerate(nomes)}
    faixas = [f for f in FAIXAS if any(l["faixa"] == f for l in volume)]
    i_f = {f: i for i, f in enumerate(faixas)}
    periodos = sorted({l["periodo"] for l in volume})
    ip = {p: i for i, p in enumerate(periodos)}

    datas = sorted({l["semana"] for l in semanas})
    i_s = {d: i for i, d in enumerate(datas)}
    sem_usos = [[0] * len(datas) for _ in nomes]
    sem_vit = [[0] * len(datas) for _ in nomes]
    sem_bat = [0] * len(datas)
    for l in semanas:
        sem_usos[ic[l["carta"]]][i_s[l["semana"]]] = l["usos"]
        sem_vit[ic[l["carta"]]][i_s[l["semana"]]] = l["vitorias"]
        sem_bat[i_s[l["semana"]]] = l["batalhas"]

    n = len(nomes)
    matriz = [0] * (n * n)
    for l in confrontos:
        matriz[ic[l["carta_a"]] * n + ic[l["carta_b"]]] = l["vitorias"]

    # para cada carta, as seis com quem ela mais vence no mesmo deck (com pelo menos 2 mil usos juntas)
    juntas: list[list] = [[] for _ in nomes]
    for l in pares:
        if l["usos"] >= MINIMO_DE_USOS_JUNTAS:
            a, b = ic[l["carta_a"]], ic[l["carta_b"]]
            juntas[a].append([b, l["usos"], l["vitorias"]])
            juntas[b].append([a, l["usos"], l["vitorias"]])
    parceiras = [sorted(l, key=lambda x: (-x[2] / x[1], x[0]))[:6] for l in juntas]

    decks_por_faixa: dict[str, list] = {}
    for l in decks:
        decks_por_faixa.setdefault(l["faixa"], []).append(
            {"c": [ic[c] for c in l["deck"]], "n": l["usos"], "v": l["vitorias"], "e": l["elixir"], "w": l["wilson_inferior"]}
        )

    return {
        "resumo": {
            **{k: (v.isoformat() if hasattr(v, "isoformat") else round(v, 5) if isinstance(v, float) else v) for k, v in resumo.items()},
            "usados_uma_vez": concentracao["usados_uma_vez"],
            "parcela_top10": round(concentracao["parcela_top10"], 5),
            "parcela_top100": round(concentracao["parcela_top100"], 5),
            "parcela_top1000": round(concentracao["parcela_top1000"], 5),
            "piso": {k: (round(v, 5) if isinstance(v, float) else v) for k, v in piso.items()},
            # saúde da carga: linhas_lidas = aceitas + soma das descartadas; os dias são os da batalha, em UTC
            "qualidade": {
                **qualidade,
                "batalha_mais_recente": qualidade["batalha_mais_recente"] and qualidade["batalha_mais_recente"].isoformat(timespec="seconds"),
                "ultimos_14_dias": [[d["dia"].isoformat(), d["batalhas"]] for d in qualidade["ultimos_14_dias"] or []],
            },
        },
        "faixas": faixas,
        "periodos": periodos,
        # "i" é o nome do arquivo do ícone oficial, servido pela própria Supercell (ver IMAGENS em site/painel.js)
        "cartas": [
            {"n": nome, "e": referencia.get(nome, {}).get("elixirCost"), "r": referencia.get(nome, {}).get("rarity"),
             "i": (referencia.get(nome, {}).get("iconUrl") or "").rsplit("/", 1)[-1].removesuffix(".png") or None}
            for nome in nomes
        ],
        # o terceiro campo é 1 quando a batalha tem conta parada no piso de troféus; o painel as deixa de fora por padrão
        "volume": [[i_f[l["faixa"]], ip[l["periodo"]], int(l["piso"]), l["batalhas"]] for l in volume],
        "uso": [[i_f[l["faixa"]], ip[l["periodo"]], int(l["piso"]), ic[l["carta"]], l["usos"], l["vitorias"], l["usos_eq"], l["vitorias_eq"]] for l in uso],
        "semanas": {"datas": [d.isoformat() for d in datas], "batalhas": sem_bat, "usos": sem_usos, "vitorias": sem_vit},
        "confrontos": matriz,
        "parceiras": parceiras,
        "niveis": [[i_f[l["faixa"]], l["degrau"], l["batalhas"], l["nivel_maior_venceu"]] for l in niveis],
        "elixir": [[i_f[l["faixa"]], l["elixir"], l["usos"], l["vitorias"]] for l in elixir],
        "decks": decks_por_faixa,
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--banco", type=Path, default=RAIZ / "royale.duckdb")
    p.add_argument("--saida", type=Path, default=RAIZ / "site" / "dados.json")
    a = p.parse_args()
    dados = montar(a.banco)
    a.saida.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{a.saida} ({a.saida.stat().st_size / 1024:.0f} KB)")
