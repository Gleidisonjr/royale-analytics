# Royale Analytics

[![Testes](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml/badge.svg)](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml)

**[Abrir o painel](https://gleidisonjr.github.io/royale-analytics/)** · [Batalhas brutas](https://github.com/Gleidisonjr/royale-analytics-data) · [Consultas SQL](analises/)

O que faz um deck vencer no Clash Royale, medido em **mais de 5,6 milhões de batalhas** de 3 milhões de jogadores,
coletadas da API oficial desde abril de 2026. A coleta roda a cada seis horas e o painel se atualiza sozinho todo dia.

[![Abertura do painel](site/painel.png)](https://gleidisonjr.github.io/royale-analytics/)

## O que os dados mostram

- **Nível decide mais do que qualquer carta.** Meio nível médio de vantagem leva o deck mais forte a vencer 58% das vezes; um nível, 63%; dois níveis, 82%. Só 24% das batalhas têm os dois decks no mesmo nível.
- **Popular não é o mesmo que forte.** Arrows é a carta mais usada (28% dos decks) e vence 50,5%. The Log, com uso parecido, vence 53,3%; a mais forte da base, Cannon Cart, aparece em menos de 2% dos decks.
- **Deck pesado perde mais.** Até 3,5 de elixir os decks vencem perto de 52%. A partir de 4,25 a taxa cai abaixo de 50%, e decks de 5,5 ganham 40%.
- **Quase todo deck é único.** São 3,1 milhões de decks distintos e 74% apareceram uma única vez. Os 100 mais usados somam 11% das partidas.
- **Duas em cada três batalhas do topo da escada têm uma conta parada no piso.** 12 mil contas jogam muito, quase não variam de troféus e vencem só 28%. Sem tratá-las, a taxa de várias cartas sobe ou cai até sete pontos (ver "Duas armadilhas dos dados").

- **Ajustando por nível e companhia, o ranking muda.** Um modelo logístico que compara os dois decks de cada batalha põe The Log (+4,5 pontos), Barbarian Barrel (+4,1) e Cannon Cart (+3,5) no topo. Night Witch sai da 86ª posição na taxa bruta para a 6ª; Elixir Golem, Clone e Mirror ficam no fim.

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
| Carga | DuckDB lê todos os arquivos em cerca de dois minutos, remove repetições, põe o nível na escala do jogo, marca as contas paradas no piso e classifica cada batalha por faixa de troféus e período | [`pipeline/carga.py`](pipeline/carga.py) |
| Análises | Onze consultas SQL, uma por pergunta | [`analises/`](analises/) |
| Painel | HTML, CSS e JavaScript sem framework; gráficos em SVG. Dispersão de uso e vitória, tier list calculada, ficha de cada carta, matriz de confrontos e os decks mais fortes | [`site/`](site/) |

### As consultas

| Arquivo | Pergunta |
|---|---|
| [`03_cartas.sql`](analises/03_cartas.sql) | Quanto cada carta é usada e quanto vence, por faixa e período, e só em partidas com níveis parecidos |
| [`04_semanas.sql`](analises/04_semanas.sql) | Como o uso e a vitória mudam semana a semana |
| [`05_confrontos.sql`](analises/05_confrontos.sql) | Carta contra carta: quem ganha de quem |
| [`06_pares.sql`](analises/06_pares.sql) | Quais cartas vencem mais quando jogam juntas |
| [`07_niveis.sql`](analises/07_niveis.sql) | Quanto pesa a vantagem de nível |
| [`08_elixir.sql`](analises/08_elixir.sql) | Custo de elixir e taxa de vitória |
| [`09_decks.sql`](analises/09_decks.sql) | Os decks mais fortes, ordenados pelo limite inferior do intervalo de Wilson |
| [`11_piso.sql`](analises/11_piso.sql) | Quantas são as contas paradas no piso de troféus e onde pesam |
| [`12_qualidade.sql`](analises/12_qualidade.sql) | Quantas linhas a carga leu, quantas descartou e por quê, e de quando é a batalha mais recente |

## Rodar na sua máquina

```bash
pip install -r requirements.txt
python -m pytest -q tests                       # 25 testes sobre uma amostra real, em poucos segundos

git clone --depth 1 https://github.com/Gleidisonjr/royale-analytics-data ../royale-analytics-data
python pipeline/carga.py                        # 5,6 milhões de batalhas no DuckDB, cerca de 2 minutos
python pipeline/exporta.py                      # refaz site/dados.json
python -m http.server -d site                   # painel em http://localhost:8000
```

## Como eu sei que os números estão certos

- **Contagem independente.** Os testes refazem uso, vitórias, confrontos e parcerias em Python puro, sem DuckDB, e comparam com o que as consultas devolvem.
- **Identidades que têm de fechar.** Cada batalha tem um vencedor e um perdedor, então as vitórias somam exatamente metade dos usos; os usos somam 16 por batalha.
- **Repetições.** A mesma batalha aparece no histórico dos dois jogadores. A amostra de teste tem repetições de propósito, e a carga tem de removê-las.
- **Regras conferidas com dado fabricado.** Um teste cria uma conta com 35 derrotas e troféus fixos e exige que ela seja marcada; outro confere o nível na escala de 1 a 16. O robô tem testes próprios, sem rede.
- **Do zero, todo dia.** O fluxo [Atualizar o painel](.github/workflows/atualizar.yml) baixa todas as batalhas, refaz as tabelas, roda os testes e só então grava o arquivo do site.

## O modelo de efeito ajustado

[`pipeline/modelo.py`](pipeline/modelo.py) ajusta uma regressão logística no estilo Bradley-Terry: em cada batalha, a variável é a diferença entre as cartas dos dois decks mais a diferença de nível médio. O coeficiente de cada carta vira "quantos pontos de vitória ela acrescenta, com níveis iguais".

- Amostra fixa de 1,5 milhão de batalhas, sem as contas paradas no piso; o sorteio sai de um hash, então o resultado se repete byte a byte.
- Treino até 30 de setembro, teste de outubro em diante. AUC de 0,60 com nível e cartas contra 0,57 só com o nível. É um ganho real e pequeno: a maior parte do resultado de uma partida não está no deck.
- Cada nível médio de vantagem multiplica a chance de vitória por 1,88.
- O elixir ficou de fora de propósito: as cartas já explicam 99,9% dele.
- Limites: os efeitos se somam (sem combinações), a habilidade do jogador não entra e ainda não há intervalo de confiança por carta.

## Duas armadilhas dos dados

A primeira versão desta análise dizia que "nível ajuda menos do que parece". Estava errada, e os dois motivos valem o registro.

1. **O nível da API não é o nível que o jogo mostra.** A API conta o nível dentro de cada raridade: uma lendária vai de 1 a 8 e uma comum de 1 a 16, e as duas no máximo têm a mesma força. Tirar a média crua mede a mistura de raridades do deck, não a força dele. A carga agora converte tudo para a escala de 1 a 16 ([`pipeline/carga.py`](pipeline/carga.py)). Com a média crua, dois níveis de vantagem davam 57% de vitória; na escala certa, 82%.
2. **Contas paradas no piso de troféus.** A escada tem pisos (14.000, 14.500) abaixo dos quais ninguém cai. Quem chega ali sem nível para se manter fica no lugar, perdendo quase tudo. São 12 mil contas, presentes em 66% das batalhas de 14 mil troféus ou mais, com 28% de vitória. Como os adversários delas vencem 72% das vezes com qualquer deck, as cartas populares entre jogadores comuns pareciam fortes. A regra para marcá-las não olha o resultado das partidas: 30 ou mais batalhas e troféus variando até 150 pontos. As análises as deixam de fora e o painel permite incluí-las para comparar.

## Decisões e trocas

| Decisão | Por quê | O que se perde |
|---|---|---|
| DuckDB em vez de um banco em servidor | Lê os arquivos compactados direto, roda em dois minutos no executor gratuito do GitHub e não custa nada | Não há consulta ao vivo; o painel mostra o retrato da última carga |
| Recarga completa todo dia, em vez de incremental | Sem estado para corromper: qualquer correção de regra vale para a base inteira na carga seguinte | Tempo cresce com a base; com dezenas de milhões de batalhas será preciso carregar por mês |
| JSON estático em vez de API | Hospedagem gratuita, sem servidor para cair, site abre mesmo se a coleta parar | Os recortes possíveis são os pré-calculados |
| Um arquivo novo por rodada de coleta | O robô nunca relê nem regrava dado antigo, então uma falha não apaga nada e o histórico do repositório não incha | Repetições entre rodadas, removidas na carga |
| Coleta pelo proxy da RoyaleAPI | A chave da API é presa a um IP e o GitHub Actions não tem IP fixo | A chave passa por um serviço de terceiros; ela só lê dados públicos e pode ser trocada a qualquer momento |

## Limites

- **A amostra não é aleatória.** O robô parte do topo dos rankings e segue de adversário em adversário, então metade das batalhas é de 14 mil troféus ou mais, e junho de 2026 sozinho tem 46% da base (uma carga em massa). As taxas valem para essa população.
- **Vitória de carta não é causa.** Uma carta vence mais quando é usada por bons jogadores e em bons decks. Tirar as contas paradas no piso e comparar decks de nível parecido reduz o problema, mas não mede habilidade.
- **As batalhas não são independentes.** O mesmo jogador aparece muitas vezes, então o intervalo de confiança mostrado é mais estreito do que deveria. O erro que importa aqui é de viés, não de amostragem.
- **Há um buraco na coleta entre 17 de novembro e 22 de dezembro de 2026.** A API passou a negar acesso e o robô continuou "verde", voltando vazio. Agora ele termina com erro quando não traz dados ou quando mais de 20% das chamadas falham, e o GitHub avisa por e-mail.
- Os nomes das cartas estão em inglês, como vêm da API.

O que falta fazer está em [`BACKLOG.md`](BACKLOG.md).

## Estrutura

```
coleta/      robô que consulta a API e arquiva as batalhas
pipeline/    carga no DuckDB, modelo de efeito ajustado e exportação para o site
analises/    uma consulta SQL por pergunta
site/        painel publicado no GitHub Pages
tests/       testes e amostra real de 3,7 mil batalhas
```

A primeira versão era uma aplicação com API em FastAPI, banco PostgreSQL e painel em React, em serviços pagos.
Reescrevi como análise reproduzível: os mesmos dados, sem servidor e sem custo, com cada número rastreável até
uma consulta. A versão antiga está na tag `v1-legado`.

## Autor

**Gleidison Jr**, analista e cientista de dados. [LinkedIn](https://www.linkedin.com/in/gleidisonjr/) · [GitHub](https://github.com/Gleidisonjr)

Código sob licença MIT. Fontes do painel: Fraunces e Inter, sob a [SIL OFL](site/fontes/LICENCA.txt). As imagens das cartas são os ícones oficiais, servidos pela Supercell; o painel só aponta para eles.

*Este material não é oficial e não é endossado pela Supercell. Para mais informações, consulte a
[Política de Conteúdo de Fãs da Supercell](https://www.supercell.com/fan-content-policy).*
