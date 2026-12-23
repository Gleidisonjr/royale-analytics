-- Decks mais fortes por faixa. Ordenados pelo limite inferior do intervalo de Wilson (95%),
-- que não premia deck com poucas partidas. Só entram decks com pelo menos 0,02% dos usos da faixa (mínimo de 300).
with por_faixa as (
    select faixa, deck, count(*) as usos, count(*) filter (where venceu) as vitorias, avg(elixir) as elixir
    from decks where not piso group by all
    union all
    select 'Todas', deck, count(*), count(*) filter (where venceu), avg(elixir)
    from decks where not piso group by all
), com_limite as (
    select *,
           (vitorias / usos + 1.96 * 1.96 / (2 * usos)
              - 1.96 * sqrt((vitorias / usos) * (1 - vitorias / usos) / usos + 1.96 * 1.96 / (4 * usos * usos)))
             / (1 + 1.96 * 1.96 / usos)                                as wilson_inferior,
           sum(usos) over (partition by faixa)                         as usos_faixa
    from por_faixa
)
select faixa, deck, usos, vitorias, round(elixir, 2) as elixir, round(wilson_inferior, 5) as wilson_inferior
from com_limite
where usos >= greatest(300, usos_faixa * 0.0002)
qualify row_number() over (partition by faixa order by wilson_inferior desc, array_to_string(deck, '|')) <= 30
order by faixa, wilson_inferior desc, array_to_string(deck, '|')
