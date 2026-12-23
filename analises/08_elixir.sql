-- Custo médio de elixir do deck e taxa de vitória.
select faixa, round(elixir * 4) / 4 as elixir, count(*) as usos, count(*) filter (where venceu) as vitorias
from decks
where not piso
group by all
order by all
