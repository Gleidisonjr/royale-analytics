-- Evolução semanal na faixa mais alta (14k+), a maior e mais estável da base.
-- Ficam de fora as semanas com menos de 20 mil batalhas.
with semanas_boas as (
    select semana, count(*) as batalhas
    from batalhas
    where faixa = '14k+'
    group by semana
    having count(*) >= 20000
)
select d.semana, s.batalhas, d.carta, count(*) as usos, count(*) filter (where d.venceu) as vitorias
from (select semana, venceu, unnest(deck) as carta from decks where faixa = '14k+') d
join semanas_boas s using (semana)
group by all
order by all
