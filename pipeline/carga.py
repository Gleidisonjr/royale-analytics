"""Carrega as batalhas arquivadas (NDJSON compactado) em um banco DuckDB.

Uso:  python pipeline/carga.py --dados ../royale-analytics-data/data/battles
      python pipeline/carga.py --dados tests/amostra --banco /tmp/teste.duckdb

Cria duas tabelas:
  batalhas  uma linha por batalha, com faixa de troféus, período e diferença de nível
  decks     duas linhas por batalha (o deck que venceu e o que perdeu)
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import duckdb

RAIZ = Path(__file__).resolve().parent.parent

COLUNAS = {
    "battle_time": "VARCHAR", "game_mode": "VARCHAR", "arena_name": "VARCHAR",
    "winner_tag": "VARCHAR", "winner_starting_trophies": "INT", "winner_crowns": "INT",
    "winner_deck": "VARCHAR[]", "winner_deck_names": "VARCHAR[]", "winner_elixir_avg": "DOUBLE", "winner_card_levels": "INT[]",
    "loser_tag": "VARCHAR", "loser_starting_trophies": "INT", "loser_crowns": "INT",
    "loser_deck": "VARCHAR[]", "loser_deck_names": "VARCHAR[]", "loser_elixir_avg": "DOUBLE", "loser_card_levels": "INT[]",
}

# A escada de troféus vai até 15 mil. O modo ranqueado (Caminho das Lendas) usa outra pontuação e fica à parte.
# A faixa sai da média de troféus dos dois jogadores, para não depender de quem venceu.
TROFEUS = "(winner_starting_trophies + loser_starting_trophies) / 2"
FAIXA = f"""case when game_mode <> 'Ladder' then 'Ranqueada'
                when {TROFEUS} >= 14000 then '14k+'
                when {TROFEUS} >= 13000 then '13-14k'
                when {TROFEUS} >= 12000 then '12-13k'
                when {TROFEUS} >= 10000 then '10-12k'
                else 'Até 10k' end"""


# Uma conta está "parada no piso" quando tem pelo menos 30 batalhas na escada e os troféus variam até 150 pontos.
PISO_BATALHAS = 30
PISO_VARIACAO = 150


def ajuste_de_nivel() -> str:
    """Mapa SQL de id da carta para o que somar ao nível que a API devolve.

    A API conta o nível dentro da raridade: uma lendária vai de 1 a 8 e uma comum de 1 a 16, e as duas no máximo
    têm a mesma força. Somando (16 - nível máximo da carta), todas ficam na escala de 1 a 16 que o jogo mostra.
    """
    cartas = json.loads((RAIZ / "pipeline" / "cartas_referencia.json").read_text(encoding="utf-8"))
    pares = ", ".join(f"'{i}': {16 - (c.get('maxLevel') or 16)}" for i, c in sorted(cartas.items()))
    return f"map {{{pares}}}"


def nivel_medio(lado: str) -> str:
    return (f"list_avg(list_transform(range(1, 9), lambda i: {lado}_card_levels[i] "
            f"+ coalesce(({ajuste_de_nivel()})[{lado}_deck[i]], 0)))")


def carregar(dados: Path, banco: Path) -> int:
    arquivos = sorted(str(p) for p in dados.rglob("*.ndjson*"))
    if not arquivos:
        raise SystemExit(f"Nenhum arquivo .ndjson em {dados}")
    banco.unlink(missing_ok=True)
    con = duckdb.connect(str(banco))
    con.execute("set preserve_insertion_order = false")
    con.execute("set memory_limit = '2GB'")          # cabe com folga no executor gratuito do GitHub
    con.execute(f"set temp_directory = '{banco.parent / 'duckdb_tmp'}'")
    con.execute(
        f"""
        create table batalhas as
        with lido as (
            select * from read_json(?, format = 'newline_delimited', columns = {COLUNAS!r})
        ), bruto as (   -- os arquivos antigos trazem a data já tratada; os novos, no formato da API (20261222T181501.000Z)
            select * replace (coalesce(try_strptime(battle_time, '%Y%m%dT%H%M%S.%gZ'), try_cast(battle_time as timestamp)) as battle_time)
            from lido
        ), unicas as (   -- a mesma batalha pode aparecer no histórico dos dois jogadores
            select * from bruto
            qualify row_number() over (partition by battle_time, winner_tag, loser_tag order by winner_crowns) = 1
        )
        select
            battle_time                                   as quando,
            {FAIXA}                                       as faixa,
            case when battle_time < date '2026-06-01' then '2026-04/05' else strftime(battle_time, '%Y-%m') end as periodo,
            date_trunc('week', battle_time)::date         as semana,
            winner_tag                                    as venc_tag,
            loser_tag                                     as perd_tag,
            winner_crowns                                 as venc_coroas,
            loser_crowns                                  as perd_coroas,
            list_sort(winner_deck_names)                  as venc_deck,
            list_sort(loser_deck_names)                   as perd_deck,
            winner_elixir_avg                             as venc_elixir,
            loser_elixir_avg                              as perd_elixir,
            {nivel_medio('winner')}                       as venc_nivel,
            {nivel_medio('loser')}                        as perd_nivel,
            game_mode = 'Ladder'                          as escada,
            winner_starting_trophies                      as venc_trofeus,
            loser_starting_trophies                       as perd_trofeus
        from unicas
        where len(winner_deck_names) = 8 and len(loser_deck_names) = 8
          and len(winner_card_levels) = 8 and len(loser_card_levels) = 8
          and winner_tag <> loser_tag
          and battle_time is not null
        """,
        [arquivos],
    )
    # Contas paradas no piso de troféus. A escada tem pisos (14.000, 14.500...) abaixo dos quais ninguém cai.
    # Quem chega a um piso sem nível para se manter fica ali, perdendo quase tudo sem sair do lugar: são contas
    # com muitas batalhas e troféus que quase não variam. Elas vencem menos de 30% e distorcem a taxa das cartas,
    # então cada batalha fica marcada e as análises as deixam de fora (o painel permite incluí-las).
    con.execute(
        f"""
        create table contas_no_piso as
        select tag, count(*) as batalhas, max(trofeus) - min(trofeus) as variacao, avg(venceu) as taxa_de_vitoria
        from (select venc_tag as tag, venc_trofeus as trofeus, 1 as venceu from batalhas where escada
              union all
              select perd_tag, perd_trofeus, 0 from batalhas where escada)
        group by tag
        having count(*) >= {PISO_BATALHAS} and max(trofeus) - min(trofeus) <= {PISO_VARIACAO}
        """
    )
    con.execute(
        """
        alter table batalhas add column piso boolean;
        update batalhas set piso = venc_tag in (select tag from contas_no_piso) or perd_tag in (select tag from contas_no_piso);
        """
    )
    con.execute(
        """
        create table decks as
        select quando, faixa, periodo, semana, piso, true as venceu, venc_deck as deck, venc_elixir as elixir,
               venc_nivel - perd_nivel as vantagem_nivel
        from batalhas
        union all
        select quando, faixa, periodo, semana, piso, false, perd_deck, perd_elixir, perd_nivel - venc_nivel
        from batalhas
        """
    )
    total = con.execute("select count(*) from batalhas").fetchone()[0]
    lidas = con.execute("select count(*) from read_json(?, format = 'newline_delimited', columns = {'battle_time': 'VARCHAR'})", [arquivos]).fetchone()[0]
    con.close()
    print(f"{len(arquivos)} arquivos, {lidas} linhas lidas, {lidas - total} repetidas ou incompletas")
    return total


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--dados", type=Path, default=RAIZ.parent / "royale-analytics-data" / "data" / "battles")
    p.add_argument("--banco", type=Path, default=RAIZ / "royale.duckdb")
    a = p.parse_args()
    print(f"{carregar(a.dados, a.banco):,} batalhas em {a.banco}".replace(",", "."))
