-- Contas paradas no piso de troféus: quantas são, quanto jogam, quanto vencem e onde pesam.
select (select count(*) from contas_no_piso)                                              as contas,
       (select sum(batalhas * taxa_de_vitoria) / sum(batalhas) from contas_no_piso)       as taxa_de_vitoria,
       count(*) filter (where piso)                                                       as batalhas,
       avg(piso::int) filter (where faixa = '14k+')                                       as parcela_em_14k,
       avg(piso::int) filter (where faixa not in ('14k+', 'Ranqueada'))                   as parcela_no_resto_da_escada
from batalhas
