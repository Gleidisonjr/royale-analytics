"""Carrega as batalhas arquivadas (NDJSON compactado) em um banco DuckDB.

Uso:  python pipeline/carga.py --dados ../royale-analytics-data/data/battles
      python pipeline/carga.py --dados tests/amostra --banco /tmp/teste.duckdb

Cria duas tabelas:
  batalhas  uma linha por batalha, com faixa de troféus, período e diferença de nível
  decks     duas linhas por batalha (o deck que venceu e o que perdeu)
"""
from __future__ import annotations

import argparse
from pathlib import Path

import duckdb

RAIZ = Path(__file__).resolve().parent.parent

COLUNAS = {
    "battle_time": "VARCHAR", "game_mode": "VARCHAR", "arena_name": "VARCHAR",
    "winner_tag": "VARCHAR", "winner_starting_trophies": "INT", "winner_crowns": "INT",
    "winner_deck_names": "VARCHAR[]", "winner_elixir_avg": "DOUBLE", "winner_card_levels": "INT[]",
    "loser_tag": "VARCHAR", "loser_starting_trophies": "INT", "loser_crowns": "INT",
    "loser_deck_names": "VARCHAR[]", "loser_elixir_avg": "DOUBLE", "loser_card_levels": "INT[]",
}

# A escada de troféus vai até 15 mil. O modo ranqueado (Caminho das Lendas) usa outra pontuação e fica à parte.
FAIXA = """case when game_mode <> 'Ladder' then 'Ranqueada'
                when winner_starting_trophies >= 14000 then '14k+'
                when winner_starting_trophies >= 13000 then '13-14k'
                when winner_starting_trophies >= 12000 then '12-13k'
                when winner_starting_trophies >= 10000 then '10-12k'
                else 'Até 10k' end"""


def carregar(dados: Path, banco: Path) -> int:
    arquivos = sorted(str(p) for p in dados.rglob("*.ndjson*"))
    if not arquivos:
        raise SystemExit(f"Nenhum arquivo .ndjson em {dados}")
    banco.unlink(missing_ok=True)
    con = duckdb.connect(str(banco))
    con.execute("set preserve_insertion_order = false")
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
            list_avg(winner_card_levels)                  as venc_nivel,
            list_avg(loser_card_levels)                   as perd_nivel
        from unicas
        where len(winner_deck_names) = 8 and len(loser_deck_names) = 8
          and len(winner_card_levels) = 8 and len(loser_card_levels) = 8
          and winner_tag <> loser_tag
          and battle_time is not null
        """,
        [arquivos],
    )
    con.execute(
        """
        create table decks as
        select quando, faixa, periodo, semana, true as venceu, venc_deck as deck, venc_elixir as elixir,
               venc_nivel - perd_nivel as vantagem_nivel
        from batalhas
        union all
        select quando, faixa, periodo, semana, false, perd_deck, perd_elixir, perd_nivel - venc_nivel
        from batalhas
        """
    )
    total = con.execute("select count(*) from batalhas").fetchone()[0]
    con.close()
    return total


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--dados", type=Path, default=RAIZ.parent / "royale-analytics-data" / "data" / "battles")
    p.add_argument("--banco", type=Path, default=RAIZ / "royale.duckdb")
    a = p.parse_args()
    print(f"{carregar(a.dados, a.banco):,} batalhas em {a.banco}".replace(",", "."))
