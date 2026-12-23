-- Batalhas por faixa de troféus e período. É o denominador da taxa de uso das cartas.
-- "piso" marca as batalhas com alguma conta parada no piso de troféus (ver pipeline/carga.py).
select faixa, periodo, piso, count(*) as batalhas
from batalhas
group by all
order by all
