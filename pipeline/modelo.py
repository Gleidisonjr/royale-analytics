"""Efeito ajustado de cada carta: a carta é forte ou só anda em boas mãos e em decks de nível alto?

Regressão logística no estilo Bradley-Terry. Em cada batalha um lado é sorteado para ser o "A" e o modelo
prevê se A venceu a partir de (carta no deck A) - (carta no deck B) e da diferença de nível médio.
Não há intercepto: com o sorteio, nenhum lado tem vantagem de partida.

O elixir médio fica de fora de propósito. Ele é a soma dos custos das cartas dividida por oito, e as cartas
já explicam 99,9% da diferença de elixir entre os decks. Com as duas coisas no modelo a previsão não muda
(mesma AUC e mesmo log-loss no teste) e o coeficiente do elixir passa a ser decidido pela penalidade, não
pelos dados. Sem ele, o efeito de cada carta já inclui o que ela custa.

Uso:  python pipeline/modelo.py                       (lê royale.duckdb, grava site/modelo.json)
      python pipeline/modelo.py --banco /tmp/t.duckdb --saida /tmp/modelo.json
"""
from __future__ import annotations

import argparse
import json
from datetime import date, datetime
from pathlib import Path

import duckdb
import numpy as np
from scipy import sparse
from scipy.special import expit
from scipy.stats import rankdata

RAIZ = Path(__file__).resolve().parent.parent
MAXIMO_DE_BATALHAS = 1_500_000  # cabe com folga no executor gratuito do GitHub (2 núcleos, 7 GB)
CORTE = date(2026, 10, 1)       # treino antes desta data, teste dela em diante
SEMENTE = "royale-2026"         # entra no hash que escolhe a amostra e o lado A
L2 = 1.0                        # penalidade leve: com um milhão de batalhas só segura as cartas raras


def amostra(banco: Path, maximo: int, semente: str) -> dict:
    """Lê as batalhas sem conta parada no piso e devolve vetores prontos para montar a matriz.

    A amostra e o lado A saem do md5 da chave da batalha, e não de um gerador de números aleatórios:
    assim o resultado não depende da ordem das linhas no banco nem da versão das bibliotecas.
    """
    con = duckdb.connect()
    con.execute("set threads=2")
    con.execute(f"attach '{banco}' as origem (read_only)")
    con.execute(
        """
        create temp table escolhidas as
        select quando, venc_deck, perd_deck, venc_nivel, perd_nivel,
               md5(concat_ws('|', ?, quando::varchar, venc_tag, perd_tag)) as sorteio
        from origem.batalhas
        where not piso and len(venc_deck) = 8 and len(perd_deck) = 8
          and venc_nivel is not null and perd_nivel is not null
        order by sorteio
        limit ?
        """,
        [semente, maximo],
    )
    nomes = [l[0] for l in con.execute(
        "select distinct unnest(venc_deck || perd_deck) as carta from escolhidas order by carta").fetchall()]
    # o primeiro caractere do hash decidiu quem entra na amostra; o lado A usa o último, que é independente dele
    colunas = ", ".join(
        [f"(list_position($nomes, venc_deck[{k}]) - 1)::smallint as v{k}" for k in range(1, 9)]
        + [f"(list_position($nomes, perd_deck[{k}]) - 1)::smallint as p{k}" for k in range(1, 9)]
    )
    dados = con.execute(
        f"""
        select right(sorteio, 1) < '8' as a_venceu, quando::date as dia,
               venc_nivel - perd_nivel as nivel, {colunas}
        from escolhidas order by sorteio
        """,
        {"nomes": nomes},
    ).fetchnumpy()
    con.close()
    return {
        "nomes": nomes,
        "a_venceu": np.asarray(dados["a_venceu"], dtype=bool),
        "dia": np.asarray(dados["dia"], dtype="datetime64[D]"),
        "nivel": np.asarray(dados["nivel"], dtype=np.float64),
        "venc": np.column_stack([np.asarray(dados[f"v{k}"], dtype=np.int32) for k in range(1, 9)]),
        "perd": np.column_stack([np.asarray(dados[f"p{k}"], dtype=np.int32) for k in range(1, 9)]),
    }


def matriz(a: dict) -> sparse.csr_matrix:
    """Uma linha por batalha: +1 nas cartas do deck A, -1 nas do B, e uma coluna final com a diferença de nível (A - B)."""
    n, cartas = len(a["a_venceu"]), len(a["nomes"])
    sinal = np.where(a["a_venceu"], 1.0, -1.0)  # o vencedor é o A em metade das batalhas
    linhas = np.arange(n, dtype=np.int64)
    m = sparse.coo_matrix(
        (
            np.concatenate([np.repeat(sinal, 8), np.repeat(-sinal, 8), sinal * a["nivel"]]),
            (
                np.concatenate([np.repeat(linhas, 8), np.repeat(linhas, 8), linhas]),
                np.concatenate([a["venc"].ravel(), a["perd"].ravel(), np.full(n, cartas)]),
            ),
        ),
        shape=(n, cartas + 1),
    ).tocsr()  # a carta presente nos dois decks soma zero
    m.eliminate_zeros()
    return m


def logistica(x: sparse.csr_matrix, y: np.ndarray, l2: float = L2) -> np.ndarray:
    """Regressão logística sem intercepto com penalidade L2, pelo método de Newton.

    Com cento e poucas colunas a hessiana é pequena e o método converge em poucas voltas até a precisão
    da máquina, o que deixa o resultado igual de uma execução para outra depois do arredondamento.
    """
    beta = np.zeros(x.shape[1])
    for _ in range(50):
        p = expit(x @ beta)
        gradiente = x.T @ (p - y) + l2 * beta
        pesado = x.multiply(np.sqrt(p * (1 - p))[:, None]).tocsr()
        hessiana = (pesado.T @ pesado).toarray() + l2 * np.eye(x.shape[1])
        passo = np.linalg.solve(hessiana, gradiente)
        beta -= passo
        if np.abs(passo).max() < 1e-10:
            break
    return beta


def avaliar(p: np.ndarray, y: np.ndarray) -> dict:
    """AUC pela estatística de Mann-Whitney (empates valem meio) e log-loss médio."""
    positivos = int(y.sum())
    negativos = len(y) - positivos
    if positivos == 0 or negativos == 0:
        return {"auc": None, "log_loss": None}
    auc = (rankdata(p)[y == 1].sum() - positivos * (positivos + 1) / 2) / (positivos * negativos)
    p = np.clip(p, 1e-12, 1 - 1e-12)
    perda = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
    return {"auc": round(float(auc), 4), "log_loss": round(float(perda), 4)}


def ajustar(banco: Path, maximo: int = MAXIMO_DE_BATALHAS, corte: date = CORTE, semente: str = SEMENTE, l2: float = L2) -> dict:
    a = amostra(Path(banco), maximo, semente)
    nomes, cartas = a["nomes"], len(a["nomes"])
    x = matriz(a)
    y = a["a_venceu"].astype(np.float64)
    treino = a["dia"] < np.datetime64(corte)
    teste = ~treino

    # validação temporal: aprende com o passado e é cobrado no futuro, como seria no uso real
    so_nivel = x[:, [cartas]]
    b_nivel = logistica(so_nivel[treino], y[treino], l2)
    b_completo = logistica(x[treino], y[treino], l2)
    avaliacao = {
        "so_nivel": avaliar(expit(so_nivel[teste] @ b_nivel), y[teste]),
        "nivel_e_cartas": avaliar(expit(x[teste] @ b_completo), y[teste]),
    }

    # coeficientes finais com tudo, para aproveitar também os meses mais recentes
    beta = logistica(x, y, l2)

    usos = np.bincount(a["venc"].ravel(), minlength=cartas) + np.bincount(a["perd"].ravel(), minlength=cartas)
    vitorias = np.bincount(a["venc"].ravel(), minlength=cartas)

    # Todo deck tem oito cartas, então somar a mesma constante a todos os coeficientes não muda nenhuma previsão:
    # só as diferenças entre cartas são medidas. Fixo o zero na média ponderada pelo uso, a "carta média" dos decks.
    # Daí a conversão: um deck médio que troca uma carta média por esta, contra outro deck médio e com níveis iguais,
    # vence com probabilidade expit(coef); "pp" é essa probabilidade menos 50%, em pontos percentuais.
    coef = beta[:cartas] - np.average(beta[:cartas], weights=usos)
    pp = 100 * (expit(coef) - 0.5)

    def periodo(filtro: np.ndarray) -> dict:
        dias = a["dia"][filtro]
        return {"de": str(dias.min()) if len(dias) else None, "ate": str(dias.max()) if len(dias) else None, "batalhas": int(filtro.sum())}

    return {
        "meta": {
            "batalhas": len(y),
            "cartas": cartas,
            "treino": periodo(treino),
            "teste": periodo(teste),
            "l2": l2,
            "avaliacao": avaliacao,
        },
        # razão de chances: por quanto se multiplica a chance de vencer a cada nível médio de vantagem
        "nivel": {"coef": round(float(beta[cartas]), 4), "razao_de_chances": round(float(np.exp(beta[cartas])), 3)},
        "cartas": [
            {"n": nomes[i], "coef": round(float(coef[i]), 4), "pp": round(float(pp[i]), 2),
             "usos": int(usos[i]), "taxa": round(float(vitorias[i] / usos[i]), 4)}
            for i in range(cartas)
        ],
    }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--banco", type=Path, default=RAIZ / "royale.duckdb")
    p.add_argument("--saida", type=Path, default=RAIZ / "site" / "modelo.json")
    a = p.parse_args()
    resultado = ajustar(a.banco)
    a.saida.write_text(json.dumps(resultado, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{a.saida} ({a.saida.stat().st_size / 1024:.0f} KB), gerado em {datetime.now():%H:%M:%S}")
