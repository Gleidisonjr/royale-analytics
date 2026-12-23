"""Confere o modelo de efeito ajustado com batalhas fabricadas, em que a resposta certa é conhecida."""
import json
import sys
from datetime import date
from pathlib import Path

import duckdb
import numpy as np
import pytest

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "pipeline"))
import modelo  # noqa: E402

COMUNS = [f"Comum {k:02d}" for k in range(12)]
EFEITO_DA_FORTE = 0.8  # em log-odds
EFEITO_DO_NIVEL = 0.7  # em log-odds por nível de vantagem
BATALHAS = 20_000
NO_PISO = 500


def fabricar(caminho: Path) -> None:
    """Duas cartas especiais entre doze comuns sem efeito nenhum.

    "Forte" aumenta a chance de vencer por construção. "Carona" não muda nada, mas aparece quase só em decks
    de nível alto, então a taxa bruta dela fica bem acima de 50%: é a carta que só anda em boas mãos.
    """
    rng = np.random.default_rng(7)

    def deck():
        nivel = float(np.round(rng.normal(13, 1) * 8) / 8)
        cartas = []
        if rng.random() < 0.4:
            cartas.append("Forte")
        if rng.random() < (0.8 if nivel > 13.5 else 0.1):
            cartas.append("Carona")
        cartas += list(rng.choice(COMUNS, size=8 - len(cartas), replace=False))
        return sorted(cartas), nivel

    linhas = []
    for k in range(BATALHAS + NO_PISO):
        (deck_a, nivel_a), (deck_b, nivel_b) = deck(), deck()
        piso = k >= BATALHAS
        vantagem = EFEITO_DA_FORTE * (("Forte" in deck_a) - ("Forte" in deck_b)) + EFEITO_DO_NIVEL * (nivel_a - nivel_b)
        # nas batalhas com conta parada no piso a Forte sempre perde: se o modelo as lesse, o efeito dela sumiria
        a_venceu = ("Forte" not in deck_a) if piso else rng.random() < 1 / (1 + np.exp(-vantagem))
        venc, perd = ((deck_a, nivel_a), (deck_b, nivel_b)) if a_venceu else ((deck_b, nivel_b), (deck_a, nivel_a))
        mes = 8 if k % 2 else 10  # metade antes do corte de outubro, metade depois
        linhas.append({"quando": f"2026-{mes:02d}-{1 + k % 28:02d} 12:00:00", "venc_tag": f"#A{k}", "perd_tag": f"#B{k}",
                       "venc_deck": venc[0], "perd_deck": perd[0], "venc_nivel": venc[1], "perd_nivel": perd[1], "piso": piso})
    ndjson = caminho.with_suffix(".ndjson")
    ndjson.write_text("\n".join(json.dumps(l) for l in linhas) + "\n", encoding="utf-8")
    con = duckdb.connect(str(caminho))
    con.execute(
        f"""create table batalhas as select * from read_json('{ndjson}', format = 'newline_delimited', columns = {{
            quando: 'TIMESTAMP', venc_tag: 'VARCHAR', perd_tag: 'VARCHAR', venc_deck: 'VARCHAR[]', perd_deck: 'VARCHAR[]',
            venc_nivel: 'DOUBLE', perd_nivel: 'DOUBLE', piso: 'BOOLEAN'}})"""
    )
    con.close()


@pytest.fixture(scope="module")
def banco(tmp_path_factory):
    caminho = tmp_path_factory.mktemp("modelo") / "fabricado.duckdb"
    fabricar(caminho)
    return caminho


@pytest.fixture(scope="module")
def resultado(banco):
    return modelo.ajustar(banco)


def test_separa_carta_forte_de_carta_que_anda_com_nivel_alto(resultado):
    cartas = {c["n"]: c for c in resultado["cartas"]}
    assert len(cartas) == 14
    # a taxa bruta elogia as duas; o modelo só a que merece
    assert cartas["Forte"]["taxa"] > 0.55 and cartas["Carona"]["taxa"] > 0.55
    assert cartas["Forte"]["coef"] == pytest.approx(EFEITO_DA_FORTE, abs=0.15)
    assert abs(cartas["Carona"]["coef"]) < 0.12 and abs(cartas["Carona"]["pp"]) < 3
    assert all(abs(cartas[n]["coef"]) < 0.15 for n in COMUNS)
    assert cartas["Forte"]["pp"] > 12
    assert resultado["nivel"]["coef"] == pytest.approx(EFEITO_DO_NIVEL, abs=0.08)
    assert resultado["nivel"]["razao_de_chances"] == pytest.approx(np.exp(resultado["nivel"]["coef"]), abs=0.01)


def test_deixa_de_fora_o_piso_e_fecha_as_contagens(resultado):
    meta = resultado["meta"]
    assert meta["batalhas"] == BATALHAS == meta["treino"]["batalhas"] + meta["teste"]["batalhas"]
    assert meta["treino"]["ate"] < "2026-10-01" <= meta["teste"]["de"]
    assert sum(c["usos"] for c in resultado["cartas"]) == 16 * BATALHAS
    # cada batalha tem um vencedor e um perdedor: as vitórias somam metade dos usos
    assert sum(c["taxa"] * c["usos"] for c in resultado["cartas"]) == pytest.approx(8 * BATALHAS, rel=1e-4)


def test_cartas_melhoram_a_previsao_fora_da_amostra(resultado):
    so_nivel, completo = resultado["meta"]["avaliacao"]["so_nivel"], resultado["meta"]["avaliacao"]["nivel_e_cartas"]
    assert 0.5 < so_nivel["auc"] < completo["auc"] < 1
    assert completo["log_loss"] < so_nivel["log_loss"] < 0.6932  # 0,6931 é o log-loss de quem chuta 50%


def test_resultado_e_deterministico(banco, resultado):
    assert json.dumps(modelo.ajustar(banco)) == json.dumps(resultado)


def test_amostra_nao_depende_da_ordem_das_linhas(banco, resultado, tmp_path):
    """A amostra e o lado A vêm do hash da batalha, então embaralhar o banco não pode mudar a amostra nem os números."""
    outro = tmp_path / "embaralhado.duckdb"
    con = duckdb.connect(str(outro))
    con.execute(f"attach '{banco}' as origem (read_only)")
    con.execute("create table batalhas as select * from origem.batalhas order by md5(venc_tag)")
    con.close()
    a, b = modelo.amostra(banco, 3000, modelo.SEMENTE), modelo.amostra(outro, 3000, modelo.SEMENTE)
    assert all(np.array_equal(a[k], b[k]) for k in a)
    assert 0.45 < a["a_venceu"].mean() < 0.55
    assert json.dumps(modelo.ajustar(outro)) == json.dumps(resultado)


def test_corte_no_futuro_nao_quebra(banco):
    """Sem batalhas de teste não há o que avaliar, mas os coeficientes continuam saindo."""
    r = modelo.ajustar(banco, corte=date(2027, 1, 1))
    assert r["meta"]["teste"] == {"de": None, "ate": None, "batalhas": 0}
    assert r["meta"]["avaliacao"]["nivel_e_cartas"] == {"auc": None, "log_loss": None}
    assert len(r["cartas"]) == 14
