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


def tags_no_piso(batalhas):
    """A regra de pipeline/carga.py refeita em Python: 30 ou mais batalhas na escada e troféus variando até 150."""
    trofeus = {}
    for b in batalhas:
        if b["game_mode"] == "Ladder":
            trofeus.setdefault(b["winner_tag"], []).append(b["winner_starting_trophies"])
            trofeus.setdefault(b["loser_tag"], []).append(b["loser_starting_trophies"])
    return {t for t, l in trofeus.items() if len(l) >= carga.PISO_BATALHAS and max(l) - min(l) <= carga.PISO_VARIACAO}


@pytest.fixture(scope="module")
def limpas(bruto):
    """Batalhas sem conta parada no piso: é sobre elas que as análises rodam."""
    piso = tags_no_piso(bruto)
    return [b for b in bruto if b["winner_tag"] not in piso and b["loser_tag"] not in piso]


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
    for _, _, _, c, u, v, u_eq, v_eq in dados["uso"]:
        nome = dados["cartas"][c]["n"]
        do_painel_u[nome] += u; do_painel_v[nome] += v
        assert v <= u and v_eq <= u_eq <= u
    assert do_painel_u == usos and do_painel_v == vitorias
    assert sum(usos.values()) == 16 * len(bruto)


def test_volume_fecha_com_o_total(dados, bruto):
    assert sum(l[3] for l in dados["volume"]) == dados["resumo"]["batalhas"] == len(bruto)


def test_confrontos(dados, limpas):
    bruto = limpas
    nomes = [c["n"] for c in dados["cartas"]]
    n = len(nomes)
    esperado = Counter()
    for b in bruto:
        for a in b["winner_deck_names"]:
            for p in b["loser_deck_names"]:
                if a not in b["loser_deck_names"] and p not in b["winner_deck_names"]:
                    esperado[(a, p)] += 1
    assert len(dados["confrontos"]) == n * n
    obtido = {(nomes[i // n], nomes[i % n]): v for i, v in enumerate(dados["confrontos"]) if v}
    assert obtido == dict(esperado)


def test_pares(banco, dados, limpas):
    bruto = limpas
    esperado = Counter()
    for b in bruto:
        for deck in (b["winner_deck_names"], b["loser_deck_names"]):
            d = sorted(deck)
            esperado.update((d[i], d[j]) for i in range(8) for j in range(i + 1, 8))
    con = duckdb.connect(str(banco), read_only=True)
    assert {(l["carta_a"], l["carta_b"]): l["usos"] for l in exporta.consulta(con, "06_pares")} == dict(esperado)
    for lista in dados["parceiras"]:
        taxas = [v / n for _, n, v in lista]
        assert len(lista) <= 6 and taxas == sorted(taxas, reverse=True) and all(n >= exporta.MINIMO_DE_USOS_JUNTAS for _, n, _ in lista)


def test_niveis(dados, limpas):
    bruto = limpas
    cartas = json.loads((RAIZ / "pipeline" / "cartas_referencia.json").read_text(encoding="utf-8"))
    # nível na escala única de 1 a 16: o da API mais (16 - nível máximo da carta)
    media = lambda ids, niveis: sum(n + 16 - cartas[i]["maxLevel"] for i, n in zip(ids, niveis)) / 8
    difs = [media(b["winner_deck"], b["winner_card_levels"]) - media(b["loser_deck"], b["loser_card_levels"]) for b in bruto]
    assert max(media(b["winner_deck"], b["winner_card_levels"]) for b in bruto) <= 16
    assert sum(n for _, _, n, _ in dados["niveis"]) == sum(1 for d in difs if d != 0)
    assert sum(w for _, _, _, w in dados["niveis"]) == sum(1 for d in difs if d > 0)
    assert dados["resumo"]["niveis_iguais"] == pytest.approx(sum(1 for d in difs if d == 0) / len(difs), abs=1e-5)


def test_elixir(dados, limpas):
    bruto = limpas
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
    assert sum(l[3] for l in d["volume"]) == d["resumo"]["batalhas"]
    assert sum(l[4] for l in d["uso"]) == 16 * d["resumo"]["batalhas"]
    assert sum(l[5] for l in d["uso"]) == 8 * d["resumo"]["batalhas"]
    assert sum(l[3] for l in d["volume"] if l[2]) == d["resumo"]["piso"]["batalhas"]
    assert len(d["confrontos"]) == n * n and all(d["confrontos"][i * n + i] == 0 for i in range(n))


def test_tabela_de_cartas_converte_o_formato_da_api():
    sys.path.insert(0, str(RAIZ / "coleta"))
    import atualiza_cartas

    resposta = {"items": [{"id": 26000000, "name": "Knight", "elixirCost": 3, "rarity": "common", "maxLevel": 16,
                           "iconUrls": {"medium": "https://exemplo/knight.png"}},
                          {"id": 26000999, "name": "Sem custo", "rarity": "rare"}]}
    cartas = atualiza_cartas.converter(resposta)
    assert cartas["26000000"] == {"name": "Knight", "elixirCost": 3, "rarity": "common", "maxLevel": 16, "iconUrl": "https://exemplo/knight.png"}
    assert cartas["26000999"]["elixirCost"] is None and cartas["26000999"]["iconUrl"] is None


def test_conta_parada_no_piso_e_nivel_na_escala_unica(tmp_path, bruto):
    """Uma conta com 35 batalhas e troféus quase fixos tem de ser marcada; o nível tem de ir para a escala de 1 a 16."""
    cartas = json.loads((RAIZ / "pipeline" / "cartas_referencia.json").read_text(encoding="utf-8"))
    modelo = next(b for b in bruto if b["game_mode"] == "Ladder")
    linhas = []
    for k in range(35):
        b = dict(modelo, battle_time=f"2026-07-01T10:{k:02d}:00", winner_tag=f"#VENCE{k}", loser_tag="#PARADA",
                 winner_starting_trophies=14000 + k, loser_starting_trophies=14000 + k % 3)
        linhas.append(json.dumps(b))
    (tmp_path / "dados").mkdir()
    with gzip.open(tmp_path / "dados" / "t.ndjson.gz", "wt", encoding="utf-8") as f:
        f.write("\n".join(linhas) + "\n")
    carga.carregar(tmp_path / "dados", tmp_path / "t.duckdb")
    con = duckdb.connect(str(tmp_path / "t.duckdb"), read_only=True)
    assert con.execute("select tag, batalhas, taxa_de_vitoria from contas_no_piso").fetchall() == [("#PARADA", 35, 0.0)]
    assert con.execute("select count(*), count(*) filter (where piso) from batalhas").fetchone() == (35, 35)
    esperado = sum(n + 16 - cartas[i]["maxLevel"] for i, n in zip(modelo["winner_deck"], modelo["winner_card_levels"])) / 8
    assert con.execute("select distinct venc_nivel from batalhas").fetchone()[0] == pytest.approx(esperado)


def test_linhas_ruins_sao_contadas_e_nao_derrubam_a_carga(tmp_path, bruto):
    """JSON quebrado, campo com tipo errado, deck de 7 cartas, data inválida, jogador contra si mesmo e repetição."""
    boas = [dict(b, battle_time=f"2026-07-0{k + 1}T10:00:00") for k, b in enumerate(bruto[:4])]
    sete = dict(bruto[4], winner_deck_names=bruto[4]["winner_deck_names"][:7])
    tipo_errado = dict(bruto[5], winner_starting_trophies="muitos")
    sem_data = dict(bruto[6], battle_time="ontem")
    espelho = dict(bruto[7], loser_tag=bruto[7]["winner_tag"])
    linhas = [json.dumps(b) for b in boas[:2]] + ['{"battle_time": "2026-07-01T1', json.dumps(sete), json.dumps(boas[0]),
              json.dumps(tipo_errado), json.dumps(sem_data), json.dumps(espelho)] + [json.dumps(b) for b in boas[2:]]
    (tmp_path / "dados").mkdir()
    with gzip.open(tmp_path / "dados" / "ruim.ndjson.gz", "wt", encoding="utf-8") as f:
        f.write("\n".join(linhas) + "\n")
    assert carga.carregar(tmp_path / "dados", tmp_path / "t.duckdb") == 4
    con = duckdb.connect(str(tmp_path / "t.duckdb"), read_only=True)
    assert con.execute("select motivo, linhas from qualidade order by ordem").fetchall() == [
        ("linha_ilegivel", 2), ("tamanho_do_deck", 1), ("data_invalida", 1), ("mesmo_jogador", 1), ("repetida", 1)]
    assert con.execute("select arquivos, linhas_lidas, batalhas, descartadas, batalha_mais_recente::varchar, dias_sem_batalha from qualidade_carga"
                       ).fetchone() == (1, 10, 4, 6, "2026-07-04 10:00:00", 0)
    assert con.execute("select count(*), sum(batalhas), max(dia)::varchar from qualidade_dias").fetchone() == (carga.DIAS_DE_FRESCOR, 4, "2026-07-04")
    assert con.execute("select count(*) from batalhas").fetchone()[0] == 4
    assert "motivo" not in [c[0] for c in con.execute("describe batalhas").fetchall()]
    assert exporta.montar(tmp_path / "t.duckdb")["resumo"]["qualidade"]["descartadas"]["linha_ilegivel"] == 2


def test_dia_sem_batalha_aparece_no_frescor(tmp_path, bruto):
    """Um buraco na coleta tem de aparecer: dia vazio na série e na contagem de dias sem batalha."""
    linhas = [json.dumps(dict(b, battle_time=f"202607{dia:02d}T101500.000Z")) for b, dia in zip(bruto, (1, 2, 2, 5))]
    (tmp_path / "dados").mkdir()
    (tmp_path / "dados" / "t.ndjson").write_text("\n".join(linhas) + "\n", encoding="utf-8")
    carga.carregar(tmp_path / "dados", tmp_path / "t.duckdb")
    q = exporta.montar(tmp_path / "t.duckdb")["resumo"]["qualidade"]
    assert q["dias_sem_batalha"] == 2 and q["batalha_mais_recente"] == "2026-07-05T10:15:00"
    assert q["ultimos_14_dias"][-5:] == [["2026-07-01", 1], ["2026-07-02", 2], ["2026-07-03", 0], ["2026-07-04", 0], ["2026-07-05", 1]]
    assert q["ultimos_14_dias"][0] == ["2026-06-22", 0]


def test_resumo_de_qualidade_fecha(dados, bruto):
    """O que foi lido tem de ser igual ao que entrou mais o que foi descartado, motivo a motivo."""
    q = dados["resumo"]["qualidade"]
    with gzip.open(AMOSTRA / "batalhas.ndjson.gz", "rt") as f:
        assert q["linhas_lidas"] == sum(1 for _ in f)
    assert list(q["descartadas"]) == carga.MOTIVOS
    assert q["linhas_lidas"] == q["aceitas"] + sum(q["descartadas"].values())
    assert q["aceitas"] == dados["resumo"]["batalhas"] == len(bruto)
    assert q["descartadas"]["repetida"] == q["linhas_lidas"] - len(bruto) > 0
    assert q["arquivos"] == 1 and q["batalha_mais_recente"][:10] == dados["resumo"]["fim"]
    assert len(q["ultimos_14_dias"]) == carga.DIAS_DE_FRESCOR and q["ultimos_14_dias"][-1][0] == dados["resumo"]["fim"]
    assert sum(n for _, n in q["ultimos_14_dias"]) <= q["aceitas"]
