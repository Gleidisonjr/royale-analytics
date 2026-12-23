-- Vantagem de nível: em que parcela das batalhas vence o deck com nível médio maior.
-- O nível já está na escala única de 1 a 16 (ver pipeline/carga.py). Degraus de um quarto de nível:
-- 0 = diferença de até 0,25; 0.25 = de 0,25 a 0,5; e assim por diante. Empates de nível ficam de fora.
select faixa,
       floor(abs(venc_nivel - perd_nivel) * 4) / 4                     as degrau,
       count(*)                                                        as batalhas,
       count(*) filter (where venc_nivel > perd_nivel)                 as nivel_maior_venceu
from batalhas
where venc_nivel <> perd_nivel and not piso
group by all
order by all
