-- Carta contra carta: quantas vezes um deck com a carta A venceu um deck com a carta B.
-- Só contam as batalhas em que A está de um lado só e B do outro só; quando a mesma carta está nos dois decks
-- ela não diz nada sobre o confronto. A taxa de A contra B sai de vitorias(A,B) / (vitorias(A,B) + vitorias(B,A)).
select venc_deck[i] as carta_a, perd_deck[j] as carta_b, count(*) as vitorias
from batalhas, range(1, 9) as p(i), range(1, 9) as q(j)
where not piso
  and not list_contains(perd_deck, venc_deck[i])
  and not list_contains(venc_deck, perd_deck[j])
group by all
order by all
