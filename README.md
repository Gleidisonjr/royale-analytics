# Royale Analytics

[![Testes](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml/badge.svg)](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml)

**[Abrir o painel](https://gleidisonjr.github.io/royale-analytics/)** · [Batalhas brutas](https://github.com/Gleidisonjr/royale-analytics-data) · [Consultas SQL](analises/)

O que faz um deck vencer no Clash Royale, medido em **mais de 5,6 milhões de batalhas** de 3 milhões de jogadores,
coletadas da API oficial desde abril de 2026. A coleta roda a cada seis horas e o painel se atualiza sozinho todo dia.

[![Abertura do painel](site/painel.png)](https://gleidisonjr.github.io/royale-analytics/)

## O que os dados mostram

- **Popular não é o mesmo que forte.** Arrows é a carta mais usada (27% dos decks) e vence 52%. Hog Rider e The Log, com menos uso, passam de 55%.
- **Nível ajuda, mas menos do que parece.** Com um nível médio de vantagem, o deck de nível maior vence 53,8% das vezes; com dois, 57%. É preciso abrir cinco níveis para chegar a 65%. O pareamento é por troféus, então quem chega à mesma faixa com cartas mais fracas costuma jogar melhor.
- **Deck pesado perde mais.** Decks de 3,25 de elixir vencem 52,9%. A partir de 4,25 a taxa cai abaixo de 50%, e decks de 5,75 ganham 30%.
- **Quase todo deck é único.** São 3,1 milhões de decks distintos e 74% apareceram uma única vez. Os 100 mais usados somam 11% das partidas.
- **Carta nova vence menos porque está em nível baixo.** Em partidas com níveis equilibrados, cartas como Phoenix e Goblin Machine sobem cinco pontos.

## Como funciona

```mermaid
flowchart LR
  A[API da Supercell] -->|robô a cada 6 h<br>GitHub Actions| B[(royale-analytics-data<br>NDJSON compactado)]
  B -->|pipeline/carga.py| C[(DuckDB)]
  C -->|analises/*.sql| D[pipeline/exporta.py]
  D --> E[site/dados.json]
  E --> F[Painel no GitHub Pages]
```

| Etapa | O que faz | Onde |
|---|---|---|
| Coleta | Robô em Python parte dos melhores do ranking e segue de adversário em adversário (busca em largura), guardando o histórico de cada jogador. Roda a cada seis horas no GitHub Actions, sem servidor | [`coleta/`](coleta/) |
| Armazenamento | Um arquivo NDJSON compactado a cada seis horas, em repositório público | [royale-analytics-data](https://github.com/Gleidisonjr/royale-analytics-data) |
| Carga | DuckDB lê os 895 arquivos em menos de um minuto, remove repetições e classifica cada batalha por faixa de troféus e período | [`pipeline/carga.py`](pipeline/carga.py) |
| Análises | Onze consultas SQL, uma por pergunta | [`analises/`](analises/) |
| Painel | HTML, CSS e JavaScript sem framework; gráficos em SVG. Dispersão de uso e vitória, tier list calculada, ficha de cada carta, matriz de confrontos e os decks mais fortes | [`site/`](site/) |

### As consultas

| Arquivo | Pergunta |
|---|---|
| [`03_cartas.sql`](analises/03_cartas.sql) | Quanto cada carta é usada e quanto vence, por faixa e período, e só em partidas com níveis equilibrados |
| [`04_semanas.sql`](analises/04_semanas.sql) | Como o uso e a vitória mudam semana a semana |
| [`05_confrontos.sql`](analises/05_confrontos.sql) | Carta contra carta: quem ganha de quem |
| [`06_pares.sql`](analises/06_pares.sql) | Quais cartas vencem mais quando jogam juntas |
| [`07_niveis.sql`](analises/07_niveis.sql) | Quanto pesa a vantagem de nível |
| [`08_elixir.sql`](analises/08_elixir.sql) | Custo de elixir e taxa de vitória |
| [`09_decks.sql`](analises/09_decks.sql) | Os decks mais fortes, ordenados pelo limite inferior do intervalo de Wilson |

## Rodar na sua máquina

```bash
pip install -r requirements.txt
python -m pytest -q tests                       # 10 testes sobre uma amostra real, em 1 segundo

git clone --depth 1 https://github.com/Gleidisonjr/royale-analytics-data ../royale-analytics-data
python pipeline/carga.py                        # 5,6 milhões de batalhas no DuckDB, cerca de 40 segundos
python pipeline/exporta.py                      # refaz site/dados.json
python -m http.server -d site                   # painel em http://localhost:8000
```

## Como eu sei que os números estão certos

- **Contagem independente.** Os testes refazem uso, vitórias, confrontos e parcerias em Python puro, sem DuckDB, e comparam com o que as consultas devolvem.
- **Identidades que têm de fechar.** Cada batalha tem um vencedor e um perdedor, então as vitórias somam exatamente metade dos usos; os usos somam 16 por batalha.
- **Repetições.** A mesma batalha aparece no histórico dos dois jogadores. A amostra de teste tem repetições de propósito, e a carga tem de removê-las.
- **Do zero, todo dia.** O fluxo [Atualizar o painel](.github/workflows/atualizar.yml) baixa todas as batalhas, refaz as tabelas, roda os testes e só então grava o arquivo do site.

## Limites

- **A amostra não é aleatória.** O robô começa pelo topo do ranking, então metade das batalhas é de 14 mil troféus ou mais. As taxas valem para essa população, não para todos os jogadores.
- **Vitória de carta não é causa.** Uma carta vence mais quando é usada por bons jogadores, em bons decks e em nível alto. O filtro de níveis equilibrados controla só o último fator.
- **Há um buraco na coleta entre 17 de novembro e 22 de dezembro de 2026**, quando a API negou acesso (a chave é presa a um IP fixo). Desde então o robô usa o proxy de IP fixo da RoyaleAPI e roda a cada seis horas.
- Os nomes das cartas estão em inglês, como vêm da API. Duas cartas novas (Ronin e Minion Giant) não têm custo de elixir na tabela de referência.

## Estrutura

```
coleta/      robô que consulta a API e arquiva as batalhas
pipeline/    carga no DuckDB e exportação para o site
analises/    uma consulta SQL por pergunta
site/        painel publicado no GitHub Pages
tests/       testes e amostra real de 3,7 mil batalhas
legado/      versão anterior (FastAPI, PostgreSQL e React), guardada como registro
```

A primeira versão era uma aplicação com API, banco e painel em serviços pagos. Reescrevi como análise reproduzível:
os mesmos dados, sem servidor e sem custo, com cada número rastreável até uma consulta.

## Autor

**Gleidison Jr**, analista e cientista de dados. [LinkedIn](https://www.linkedin.com/in/gleidisonjr/) · [GitHub](https://github.com/Gleidisonjr)

Código sob licença MIT. Fonte do painel: Archivo, sob a [SIL OFL](site/fontes/LICENCA.txt). As imagens das cartas são os ícones oficiais, servidos pela Supercell; o painel só aponta para eles.

*Este material não é oficial e não é endossado pela Supercell. Para mais informações, consulte a
[Política de Conteúdo de Fãs da Supercell](https://www.supercell.com/fan-content-policy).*
