-- Carta contra carta: quantas vezes um deck com a carta A venceu um deck com a carta B.
-- A taxa de A contra B sai de vitorias(A,B) / (vitorias(A,B) + vitorias(B,A)).
select venc_deck[i] as carta_a, perd_deck[j] as carta_b, count(*) as vitorias
from batalhas, range(1, 9) as p(i), range(1, 9) as q(j)
where venc_deck[i] <> perd_deck[j]
group by all
order by all
