-- Evolução semanal na escada a partir de 12 mil troféus, sem as contas paradas no piso.
-- Ficam de fora as semanas com menos de 15 mil batalhas.
with base as (
    select * from decks where faixa in ('12-13k', '13-14k', '14k+') and not piso
), semanas_boas as (
    select semana, count(*) / 2 as batalhas
    from base
    group by semana
    having count(*) / 2 >= 15000
)
select d.semana, s.batalhas, d.carta, count(*) as usos, count(*) filter (where d.venceu) as vitorias
from (select semana, venceu, unnest(deck) as carta from base) d
join semanas_boas s using (semana)
group by all
order by all
