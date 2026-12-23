-- Uso e vitórias de cada carta, por faixa e período.
-- As colunas "_eq" contam só batalhas equilibradas: até um quarto de nível de diferença média entre os decks.
select faixa, periodo, piso, carta,
       count(*)                                                        as usos,
       count(*) filter (where venceu)                                  as vitorias,
       count(*) filter (where abs(vantagem_nivel) <= 0.25)             as usos_eq,
       count(*) filter (where venceu and abs(vantagem_nivel) <= 0.25)  as vitorias_eq
from (select faixa, periodo, piso, venceu, vantagem_nivel, unnest(deck) as carta from decks)
group by all
order by all
