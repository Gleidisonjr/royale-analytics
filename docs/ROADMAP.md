# Roadmap — Royale Analytics

Priorização para evolução do portfólio (analista / cientista de dados).

## Fase 1 — Consistência e apresentação ✅ em andamento

- [x] Repositório Git + README + CHANGELOG
- [x] UI com contagem dinâmica de batalhas
- [x] Dados brutos fora do Git + instruções de reprodução
- [ ] Screenshots/GIF no README (`docs/assets/`)
- [ ] Deploy demo (Vercel + Railway/Render)
- [ ] Tag `v0.1.0` no GitHub

## Fase 2 — Profundidade analítica

- [ ] Win rate por **nível de carta** (campo já no battlelog)
- [ ] Segmentação Path of Legends / faixas de troféus avançadas
- [ ] Série temporal de meta (`meta_snapshot.py` → API + gráfico)
- [ ] Notebook Jupyter: EDA + hipóteses + testes estatísticos
- [ ] Página **Comparador de jogadores** (radar chart)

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
