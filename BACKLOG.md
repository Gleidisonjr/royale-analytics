# Backlog

O que ficou para depois, em ordem de valor.

## Análise

- [ ] **Efeito ajustado de cada carta.** Regressão logística ou Bradley-Terry com a diferença de cartas entre os decks, o nível e a faixa, para separar "a carta é forte" de "a carta anda em boas mãos". Teste de viabilidade já feito em 257 mil batalhas (treino até setembro, teste em outubro e novembro): AUC de 0,70.
- [ ] **Intervalos por jogador.** Trocar o intervalo de Wilson por bootstrap por jogador, já que as batalhas do mesmo jogador não são independentes.
- [ ] **Mudança de meta.** Detectar pontos de ruptura no uso semanal de cada carta e marcar as datas no gráfico.
- [ ] **Arquétipos de deck.** Agrupar os 3,1 milhões de decks por semelhança e montar a matriz arquétipo contra arquétipo.
- [ ] **Reponderação por faixa.** Taxas ponderadas pela distribuição real de troféus, em vez da distribuição da amostra.
- [ ] **Entender as contas paradas no piso.** Os identificadores vêm em blocos seguidos, o que sugere contas criadas em lote. Hoje a análise só as separa; falta investigar o que são.

## Engenharia

- [ ] **Carga por mês.** Guardar os meses fechados em Parquet e reler só o mês corrente, para a carga não crescer com a base.
- [ ] **Compactar o repositório de dados.** Os arquivos antigos foram regravados muitas vezes e o histórico tem 1,7 GB para 0,7 GB de dado vivo. Opção sem custo: Parquet mensal em GitHub Releases.
- [ ] **Frescor do dado no painel.** Mostrar a data da última batalha e quantas linhas a carga descartou.
- [ ] **Fixar as ações do GitHub por hash** e ligar o Dependabot.

## Painel

- [ ] Conferir o site no ar com as imagens reais das cartas (o ambiente de desenvolvimento não alcança o servidor de imagens).
- [ ] Matriz de confrontos em tabela HTML real, com nomes acessíveis nas colunas.
- [ ] Tabela completa das 124 cartas como alternativa à dispersão.
- [ ] Gerar no pipeline os textos de descrição da página (título e prévia de compartilhamento) com os números do dia.

## Publicação

- [ ] Repositório público com histórico limpo (o atual guarda uma senha antiga no histórico e o e-mail pessoal nos commits).
- [ ] Ativar o GitHub Pages e conferir o site com as imagens reais.
