-- Placar das batalhas, em coroas.
select venc_coroas, perd_coroas, count(*) as batalhas
from batalhas
group by all
order by batalhas desc
