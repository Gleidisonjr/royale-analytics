-- Duas cartas no mesmo deck: quantas vezes aparecem juntas e quantas vencem (sem as contas paradas no piso).
-- O deck já está em ordem alfabética, então i < j garante carta_a < carta_b.
select deck[i] as carta_a, deck[j] as carta_b, count(*) as usos, count(*) filter (where venceu) as vitorias
from decks, range(1, 9) as p(i), range(1, 9) as q(j)
where i < j and not piso
group by all
order by all
