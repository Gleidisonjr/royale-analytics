# Dicas de especialista — Portfólio Data / ML / Engenharia

Recomendações para posicionar o **Royale Analytics** como projeto sênior de portfólio.

## 1. Narrativa (o que recrutadores leem em 30s)

No README e no LinkedIn, use **STAR enxuto**:

- **Situação:** meta de Clash Royale muda a cada balanceamento; sites agregam pouco contexto.
- **Tarefa:** construir analytics reproduzível com dados primários.
- **Ação:** crawler BFS + 500k batalhas + API + dashboard.
- **Resultado:** win rates por carta/arena/troféu, heatmap de matchup, insight de elixir.

Números concretos vencem adjetivos (“profissional”, “robusto”).

## 2. O que separa analista de “dashboard bonito”

| Nível | O que mostrar |
|-------|----------------|
| Analista | Hipóteses, filtros, segmentação, limitações da amostra |
| Cientista | Testes de significância, intervalos de confiança, validação temporal |
| Eng. dados | Linhagem, SLA de ingestão, qualidade (`data_quality.py`) |
| Eng. software | API contract, cache, CI, `.gitignore` correto |

Você já tem qualidade de dados e cache — **documente um gráfico de auditoria** no notebook.

## 3. Melhorias de alto impacto (ordem sugerida)

1. **Screenshots + demo deploy** — maior ROI para RH.
2. **Notebook “Meta Report Q1”** — 8–12 células, export PDF.
3. **Intervalo de confiança** nas barras de win rate (Wilson score).
4. **Sample dataset 10k** no repo — qualquer um clona e roda em 1 min.
5. **ML por último** — só depois da narrativa EDA estar redonda.

## 4. Armadilhas a evitar

- Subir `battles.ndjson` no GitHub (limite 100 MB; use release ou DVC).
- Prometer “tempo real” — você tem batch + cache (seja honesto).
- Comparar com RoyaleAPI descontinuada — cite **API Supercell**.
- Win rate sem `min_games` — sempre mostrar tamanho amostral.

## 5. Frases prontas para CV

- Desenvolvi pipeline ETL assíncrono (BFS) ingerindo **500k+** partidas ranked via API REST com rate limiting.
- Implementei camada analítica em **pandas** (win rate, sinergias, matchup O(n)) servida por **FastAPI** com cache em memória.
- Construí dashboard **React/TypeScript** para exploração de meta com filtros por faixa de troféus e heatmap carta×carta.

## 6. Uso de IA no projeto (transparência positiva)

É aceitável usar Cursor/Claude para velocidade se **você** domina:

- Por que o matchup usa dict e não DataFrame 19M linhas.
- Como o BFS evita loops (`visited_tags.txt`).
- Trade-off cache vs PostgreSQL.

Mencione “desenvolvido com assistência de IA, arquitetura e validação manual” se quiser honestidade extra.

## 7. Próxima sessão de trabalho sugerida

1. Push GitHub + CI verde  
2. Capturar 4 screenshots  
3. Notebook EDA de 1 insight + 1 gráfico publicável  
4. Deploy frontend estático + API em Railway  
