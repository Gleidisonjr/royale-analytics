-- Uso e vitórias de cada carta, por faixa e período.
-- As colunas "_eq" contam só batalhas equilibradas: diferença média de nível de até meio nível entre os decks.
select faixa, periodo, carta,
       count(*)                                                        as usos,
       count(*) filter (where venceu)                                  as vitorias,
       count(*) filter (where abs(vantagem_nivel) <= 0.5)              as usos_eq,
       count(*) filter (where venceu and abs(vantagem_nivel) <= 0.5)   as vitorias_eq
from (select faixa, periodo, venceu, vantagem_nivel, unnest(deck) as carta from decks)
group by all
order by all
