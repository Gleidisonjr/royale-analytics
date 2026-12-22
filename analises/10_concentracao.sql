-- Quão concentrado é o uso de decks.
with d as (select deck, count(*) as usos from decks group by deck),
     r as (select usos, row_number() over (order by usos desc, array_to_string(deck, '|')) as posicao from d)
select count(*)                                              as decks_distintos,
       count(*) filter (where usos = 1)                      as usados_uma_vez,
       sum(usos) filter (where posicao <= 10) / sum(usos)    as parcela_top10,
       sum(usos) filter (where posicao <= 100) / sum(usos)   as parcela_top100,
       sum(usos) filter (where posicao <= 1000) / sum(usos)  as parcela_top1000
from r
