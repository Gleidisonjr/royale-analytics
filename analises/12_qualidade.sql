-- A carga está saudável? Quantas linhas foram lidas e descartadas (por motivo), quão recente é a base
-- e quantas batalhas chegaram em cada um dos últimos 14 dias de dados (ver pipeline/carga.py).
select c.arquivos,
       c.linhas_lidas,
       c.batalhas                                                                        as aceitas,
       (select map(list(motivo order by ordem), list(linhas order by ordem)) from qualidade) as descartadas,
       c.batalha_mais_recente,
       c.dias_sem_batalha,
       (select list({'dia': dia, 'batalhas': batalhas} order by dia) from qualidade_dias)    as ultimos_14_dias
from qualidade_carga c
