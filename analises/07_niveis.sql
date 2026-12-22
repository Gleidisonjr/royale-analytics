-- Vantagem de nível: em que parcela das batalhas vence o deck com nível médio maior.
-- Degrau 0 = diferença de até meio nível; 0.5 = de meio a um nível; e assim por diante. Empates de nível ficam de fora.
select faixa,
       floor(abs(venc_nivel - perd_nivel) * 2) / 2                     as degrau,
       count(*)                                                        as batalhas,
       count(*) filter (where venc_nivel > perd_nivel)                 as nivel_maior_venceu
from batalhas
where venc_nivel <> perd_nivel
group by all
order by all
