-- Batalhas por faixa de troféus e período. É o denominador da taxa de uso das cartas.
select faixa, periodo, count(*) as batalhas
from batalhas
group by all
order by all
