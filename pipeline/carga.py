"""Carrega as batalhas arquivadas (NDJSON compactado) em um banco DuckDB.

Uso:  python pipeline/carga.py --dados ../royale-analytics-data/data/battles
      python pipeline/carga.py --dados tests/amostra --banco /tmp/teste.duckdb

Cria as tabelas:
  batalhas         uma linha por batalha, com faixa de troféus, período e diferença de nível
  decks            duas linhas por batalha (o deck que venceu e o que perdeu)
  contas_no_piso   contas paradas no piso de troféus
  qualidade        linhas descartadas, uma linha por motivo
  qualidade_carga  arquivos, linhas lidas, batalha mais recente e dias sem batalha
  qualidade_dias   batalhas por dia nos últimos 14 dias de dados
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


# Por que uma linha lida não vira batalha, na ordem em que os motivos são testados (cada linha conta em um só).
MOTIVOS = ["linha_ilegivel", "tamanho_do_deck", "data_invalida", "mesmo_jogador", "repetida"]
# Campos sem os quais a batalha não serve. Com ignore_errors, JSON quebrado vira uma linha toda nula e um campo
# com tipo errado vira nulo; nos dois casos a linha conta como ilegível em vez de derrubar a carga.
OBRIGATORIOS = [c for c in COLUNAS if c != "arena_name"]
DEFEITO = f"""case when {' or '.join(f'{c} is null' for c in OBRIGATORIOS)} then 'linha_ilegivel'
                  when len(winner_deck_names) <> 8 or len(loser_deck_names) <> 8
                    or len(winner_card_levels) <> 8 or len(loser_card_levels) <> 8 then 'tamanho_do_deck'
                  when quando is null then 'data_invalida'
                  when winner_tag = loser_tag then 'mesmo_jogador' end"""
DIAS_DE_FRESCOR = 14


def ajuste_de_nivel() -> tuple[list[str], list[int]]:
    """Ids das cartas e o que somar ao nível que a API devolve para cada uma.

    A API conta o nível dentro da raridade: uma lendária vai de 1 a 8 e uma comum de 1 a 16, e as duas no máximo
    têm a mesma força. Somando (16 - nível máximo da carta), todas ficam na escala de 1 a 16 que o jogo mostra.
    """
    cartas = json.loads((RAIZ / "pipeline" / "cartas_referencia.json").read_text(encoding="utf-8"))
    ids = sorted(cartas)
    return ids, [16 - (cartas[i].get("maxLevel") or 16) for i in ids]


def nivel_medio(lado: str) -> str:
    """Nível médio do deck na escala de 1 a 16.

    O id da carta vira o código de um ENUM (busca por hash) e o código é a posição na lista de ajustes. Um mapa
    SQL de id para ajuste dá o mesmo número, mas procura a chave uma a uma e custava três vezes mais.
    Carta fora da tabela de referência fica sem ajuste.
    """
    ajustes = ajuste_de_nivel()[1]
    return (f"list_avg(list_transform(range(1, 9), lambda i: {lado}_card_levels[i] "
            f"+ coalesce(({ajustes})[enum_code(try_cast({lado}_deck[i] as id_de_carta)) + 1], 0)))")


def carregar(dados: Path, banco: Path) -> int:
    arquivos = sorted(str(p) for p in dados.rglob("*.ndjson*"))
    if not arquivos:
        raise SystemExit(f"Nenhum arquivo .ndjson em {dados}")
    banco.unlink(missing_ok=True)
    con = duckdb.connect(str(banco))
    con.execute("set preserve_insertion_order = false")
    con.execute("set memory_limit = '2GB'")          # cabe com folga no executor gratuito do GitHub
    con.execute(f"set temp_directory = '{banco.parent / 'duckdb_tmp'}'")
    con.execute("create type id_de_carta as enum (" + ", ".join(f"'{i}'" for i in ajuste_de_nivel()[0]) + ")")
    # Os arquivos são lidos uma vez só. Toda linha entra na tabela com o motivo do descarte (nulo se a batalha
    # vale); depois de contar os motivos, as descartadas saem. Ler de novo só para contar dobrava o tempo da carga.
    con.execute(
        f"""
        create table batalhas as
        with lido as (
            select * from read_json(?, format = 'newline_delimited', columns = {COLUNAS!r}, ignore_errors = true)
        ), bruto as (   -- os arquivos antigos trazem a data já tratada; os novos, no formato da API (20261222T181501.000Z)
            select *, coalesce(try_strptime(battle_time, '%Y%m%dT%H%M%S.%gZ'), try_cast(battle_time as timestamp)) as quando
            from lido
        ), marcado as (
            select *, {DEFEITO} as defeito from bruto
        ), unicas as (   -- a mesma batalha pode aparecer no histórico dos dois jogadores; só as válidas disputam a vaga
            select *, row_number() over (partition by quando, winner_tag, loser_tag, defeito order by winner_crowns) as vez
            from marcado
        )
        select
            quando,
            {FAIXA}                                       as faixa,
            case when quando < date '2026-06-01' then '2026-04/05' else strftime(quando, '%Y-%m') end as periodo,
            date_trunc('week', quando)::date              as semana,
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
            loser_starting_trophies                       as perd_trofeus,
            coalesce(defeito, case when vez > 1 then 'repetida' end) as motivo
        from unicas
        """,
        [arquivos],
    )
    # Uma linha por motivo, mesmo com contagem zero, para o painel e os testes não dependerem de o defeito existir.
    con.execute(
        """
        create table qualidade as
        select m.ordem, m.motivo, count(b.motivo) as linhas
        from (select unnest(range(1, len($motivos) + 1)) as ordem, unnest($motivos) as motivo) m
        left join batalhas b using (motivo)
        group by all
        order by m.ordem
        """,
        {"motivos": MOTIVOS},
    )
    lidas = con.execute("select count(*) from batalhas").fetchone()[0]
    con.execute(
        """
        delete from batalhas where motivo is not null;
        alter table batalhas drop column motivo;
        drop type id_de_carta;
        """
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
    # Frescor e volume. O dia é o da batalha (em UTC), não o do arquivo: a API devolve só as últimas partidas de cada
    # jogador, então coleta parada aparece aqui como dia vazio. Os últimos 14 dias terminam na batalha mais recente.
    con.execute(
        f"""
        create table qualidade_dias as
        with por_dia as (select quando::date as dia, count(*) as batalhas from batalhas group by all),
             fim as (select max(dia) as dia from por_dia)
        select d.dia::date as dia, coalesce(p.batalhas, 0) as batalhas
        from fim, generate_series(fim.dia - {DIAS_DE_FRESCOR - 1}, fim.dia, interval 1 day) as d(dia)
        left join por_dia p on p.dia = d.dia
        order by 1
        """
    )
    con.execute(
        """
        create table qualidade_carga as
        select $arquivos::bigint                               as arquivos,
               $lidas::bigint                                  as linhas_lidas,
               count(*)                                        as batalhas,
               (select sum(linhas) from qualidade)::bigint     as descartadas,
               max(quando)                                     as batalha_mais_recente,
               coalesce(max(quando::date) - min(quando::date) + 1 - count(distinct quando::date), 0) as dias_sem_batalha
        from batalhas
        """,
        {"arquivos": len(arquivos), "lidas": lidas},
    )
    total, recente, vazios = con.execute("select batalhas, batalha_mais_recente, dias_sem_batalha from qualidade_carga").fetchone()
    descartes = ", ".join(f"{linhas} {motivo}" for motivo, linhas in con.execute("select motivo, linhas from qualidade order by ordem").fetchall())
    con.close()
    print(f"{len(arquivos)} arquivos, {lidas} linhas lidas, {lidas - total} descartadas ({descartes})")
    print(f"batalha mais recente em {recente}, {vazios} dias sem batalha no período")
    return total


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--dados", type=Path, default=RAIZ.parent / "royale-analytics-data" / "data" / "battles")
    p.add_argument("--banco", type=Path, default=RAIZ / "royale.duckdb")
    a = p.parse_args()
    print(f"{carregar(a.dados, a.banco):,} batalhas em {a.banco}".replace(",", "."))
