"""Confere a carga e as consultas contra uma contagem independente, feita em Python puro, sobre uma amostra real."""
import gzip
import json
import math
import sys
from collections import Counter
from pathlib import Path

import duckdb
import pytest

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "pipeline"))
import carga  # noqa: E402
import exporta  # noqa: E402

AMOSTRA = RAIZ / "tests" / "amostra"


@pytest.fixture(scope="module")
def bruto():
    """Batalhas da amostra sem repetição, lidas sem passar pelo DuckDB."""
    vistas = {}
    with gzip.open(AMOSTRA / "batalhas.ndjson.gz", "rt", encoding="utf-8") as f:
        for linha in f:
            b = json.loads(linha)
            vistas[(b["battle_time"], b["winner_tag"], b["loser_tag"])] = b
    return list(vistas.values())


@pytest.fixture(scope="module")
def banco(tmp_path_factory):
    caminho = tmp_path_factory.mktemp("banco") / "amostra.duckdb"
    carga.carregar(AMOSTRA, caminho)
    return caminho


@pytest.fixture(scope="module")
def dados(banco):
    return exporta.montar(banco)


def wilson_inferior(v, n, z=1.96):
    p = v / n
    return (p + z * z / (2 * n) - z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n)


def test_carga_remove_repeticoes(banco, bruto):
    con = duckdb.connect(str(banco), read_only=True)
    total, decks, vitorias = con.execute("select (select count(*) from batalhas), count(*), count(*) filter (where venceu) from decks").fetchone()
    with gzip.open(AMOSTRA / "batalhas.ndjson.gz", "rt") as f:
        assert sum(1 for _ in f) > len(bruto), "a amostra deveria ter linhas repetidas"
    assert total == len(bruto)
    assert decks == 2 * total and vitorias == total


def test_uso_e_vitorias_por_carta(dados, bruto):
    usos, vitorias = Counter(), Counter()
    for b in bruto:
        usos.update(b["winner_deck_names"]); vitorias.update(b["winner_deck_names"]); usos.update(b["loser_deck_names"])
    do_painel_u, do_painel_v = Counter(), Counter()
    for _, _, c, u, v, u_eq, v_eq in dados["uso"]:
        nome = dados["cartas"][c]["n"]
        do_painel_u[nome] += u; do_painel_v[nome] += v
        assert v <= u and v_eq <= u_eq <= u
    assert do_painel_u == usos and do_painel_v == vitorias
    assert sum(usos.values()) == 16 * len(bruto)


def test_volume_fecha_com_o_total(dados, bruto):
    assert sum(n for _, _, n in dados["volume"]) == dados["resumo"]["batalhas"] == len(bruto)


def test_confrontos(dados, bruto):
    nomes = [c["n"] for c in dados["cartas"]]
    n = len(nomes)
    esperado = Counter()
    for b in bruto:
        for a in b["winner_deck_names"]:
            for p in b["loser_deck_names"]:
                if a != p:
                    esperado[(a, p)] += 1
    assert len(dados["confrontos"]) == n * n
    obtido = {(nomes[i // n], nomes[i % n]): v for i, v in enumerate(dados["confrontos"]) if v}
    assert obtido == dict(esperado)


def test_pares(dados, bruto):
    nomes = [c["n"] for c in dados["cartas"]]
    esperado = Counter()
    for b in bruto:
        for deck in (b["winner_deck_names"], b["loser_deck_names"]):
            d = sorted(deck)
            esperado.update((d[i], d[j]) for i in range(8) for j in range(i + 1, 8))
    assert {(nomes[a], nomes[b]): u for a, b, u, _ in dados["pares"]} == dict(esperado)


def test_niveis(dados, bruto):
    media = lambda l: sum(l) / len(l)
    difs = [media(b["winner_card_levels"]) - media(b["loser_card_levels"]) for b in bruto]
    assert sum(n for _, _, n, _ in dados["niveis"]) == sum(1 for d in difs if d != 0)
    assert sum(w for _, _, _, w in dados["niveis"]) == sum(1 for d in difs if d > 0)
    assert dados["resumo"]["niveis_iguais"] == pytest.approx(sum(1 for d in difs if d == 0) / len(difs), abs=1e-5)


def test_elixir(dados, bruto):
    assert sum(u for _, _, u, _ in dados["elixir"]) == 2 * len(bruto)
    assert sum(v for _, _, _, v in dados["elixir"]) == len(bruto)


def test_decks_e_wilson(dados):
    for faixa, lista in dados["decks"].items():
        limites = [d["w"] for d in lista]
        assert limites == sorted(limites, reverse=True), faixa
        for d in lista:
            assert len(set(d["c"])) == 8 and d["v"] <= d["n"]
            assert d["w"] == pytest.approx(wilson_inferior(d["v"], d["n"]), abs=1e-5)


def test_exportacao_e_estavel(banco, dados):
    assert json.dumps(exporta.montar(banco)) == json.dumps(dados)


def test_arquivo_publicado():
    """O arquivo que o site lê tem de fechar por dentro."""
    d = json.loads((RAIZ / "site" / "dados.json").read_text(encoding="utf-8"))
    n = len(d["cartas"])
    assert sum(b for _, _, b in d["volume"]) == d["resumo"]["batalhas"]
    assert sum(l[3] for l in d["uso"]) == 16 * d["resumo"]["batalhas"]
    assert sum(l[4] for l in d["uso"]) == 8 * d["resumo"]["batalhas"]
    assert len(d["confrontos"]) == n * n and all(d["confrontos"][i * n + i] == 0 for i in range(n))
    assert sum(v for _, _, v in d["coroas"]) == d["resumo"]["batalhas"]


def test_tabela_de_cartas_converte_o_formato_da_api():
    sys.path.insert(0, str(RAIZ / "coleta"))
    import atualiza_cartas

    resposta = {"items": [{"id": 26000000, "name": "Knight", "elixirCost": 3, "rarity": "common", "maxLevel": 16,
                           "iconUrls": {"medium": "https://exemplo/knight.png"}},
                          {"id": 26000999, "name": "Sem custo", "rarity": "rare"}]}
    cartas = atualiza_cartas.converter(resposta)
    assert cartas["26000000"] == {"name": "Knight", "elixirCost": 3, "rarity": "common", "maxLevel": 16, "iconUrl": "https://exemplo/knight.png"}
    assert cartas["26000999"]["elixirCost"] is None and cartas["26000999"]["iconUrl"] is None
