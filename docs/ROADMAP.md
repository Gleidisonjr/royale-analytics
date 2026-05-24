# Roadmap — Royale Analytics

Priorização para evolução do portfólio (analista / cientista de dados).

## Fase 1 — Consistência e apresentação ✅ em andamento

- [x] Repositório Git privado + README + CHANGELOG
- [x] UI com contagem dinâmica de batalhas
- [x] Sample 10k + pytest + setup.ps1
- [x] Notebook EDA inicial
- [ ] Screenshots/GIF no README (`docs/assets/`)
- [ ] CI verde no GitHub
- [ ] ~~Deploy demo~~ → **fase final** (projeto completo)

## Fase 2 — Profundidade analítica

- [x] Win rate por **nível de carta** + deck avg level (`analytics/card_level_stats.py`)
- [x] Intervalos **Wilson 95%** em agregados de carta
- [x] Página **Comparador de jogadores** (radar chart, API live)
- [ ] Segmentação Path of Legends / faixas de troféus avançadas
- [ ] Série temporal de meta (`meta_snapshot.py` → API + gráfico)
- [ ] Notebook Jupyter: expandir EDA com Wilson e níveis

## Fase 3 — ML e diferenciação

- [ ] Baseline: regressão logística P(vitória | composição de deck)
- [ ] Modelo: XGBoost com validação temporal (train em patch N, test N+1)
- [ ] Métricas: AUC, calibration plot, SHAP para interpretabilidade
- [ ] Clustering k-means de arquétipos de deck

## Fase 4 — Engenharia de dados (opcional)

- [ ] PostgreSQL + Alembic (schema em `requirements.txt` já previsto)
- [ ] Job diário de ingestão + dbt ou scripts SQL de agregação
- [ ] Redis para cache distribuído (se deploy multi-instância)

## Fase 5 — Storytelling externo

- [ ] Artigo LinkedIn / post técnico com 3 insights + código
- [ ] Vídeo curto (2–3 min) navegando o dashboard
- [ ] Dataset sample público (10k batalhas anonimizadas) para clonar sem crawler
