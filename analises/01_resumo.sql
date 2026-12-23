-- Tamanho e período da base.
select count(*)                                                        as batalhas,
       min(quando)::date                                               as inicio,
       max(quando)::date                                               as fim,
       (select count(distinct t) from (select venc_tag as t from batalhas union all select perd_tag from batalhas)) as jogadores,
       (select count(distinct c) from (select unnest(deck) as c from decks)) as cartas,
       (select count(distinct deck) from decks)                        as decks_distintos,
       avg((venc_nivel = perd_nivel)::int) filter (where not piso)     as niveis_iguais,
       avg((abs(venc_nivel - perd_nivel) < 0.5)::int) filter (where not piso) as menos_de_meio_nivel,
       avg((venc_elixir < perd_elixir)::int) filter (where not piso)   as deck_mais_barato_venceu,
       avg((venc_elixir > perd_elixir)::int) filter (where not piso)   as deck_mais_caro_venceu
from batalhas
