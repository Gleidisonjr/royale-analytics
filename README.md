# Royale Analytics

[![CI](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml/badge.svg)](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://python.org)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110-009688.svg)](https://fastapi.tiangolo.com)

Plataforma de **analytics e ciência de dados** para **Clash Royale**, construída como projeto de portfólio profissional. Coleta batalhas reais via API oficial Supercell, calcula win rates, sinergias, matchups e tendências temporais **in-house** — a API não entrega essas métricas prontas — e expõe tudo em um dashboard interativo React.

> **v0.6.1** — 601.761 batalhas coletadas · 9 páginas · 3 camadas analíticas · Deploy planejado para fase final.

---

## Por que este projeto importa

1. **Problema real:** jogadores e criadores de conteúdo precisam entender o meta (cartas fortes, counters, elixir ótimo) com evidência estatística, não só opinião.
2. **Desafio técnico:** a Supercell API retorna eventos brutos (batalha a batalha), não agregados. Todo o processamento estatístico é construído do zero.
3. **Insight publicável:** no recorte atual, elixir médio dos vencedores (~3.68) é menor que o dos perdedores — decks mais enxutos performam melhor no ladder analisado.

### Diferenciais vs concorrência

| Métrica | Royale Analytics | RoyaleAPI / Supercell API |
|---|---|---|
| Win rate com IC Wilson 95% | ✅ | ❌ |
| Heatmap matchup carta × carta (14.192 pares) | ✅ | ❌ |
| Win rate por nível de carta (análise P2W) | ✅ | ❌ |
| Evolução temporal do win rate com janelas configuráveis | ✅ | ❌ |
| Recomendador de decks por inventário | ✅ | ❌ |
| Sinergias entre pares de cartas (lift) | ✅ | ❌ |
| Clustering de arquétipos de deck (KMeans + PCA) | ✅ | ❌ |
| Comparador de jogadores com radar chart | ✅ | ❌ |
| Live meta de snapshots de decks ativos | ✅ | parcial |

---

## Stack Técnica

| Camada | Tecnologias | Porta |
|--------|-------------|-------|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, shadcn/ui, Framer Motion | `5173` |
| **API** | FastAPI, pandas, SQLAlchemy, APScheduler, cache em memória | `8002` |
| **Banco** | PostgreSQL 16 (Docker), 601k+ batalhas ladder | Docker |
| **Analytics** | Python (pandas, scikit-learn, scipy), Jupyter notebooks | `notebooks/` |
| **Visualizações** | matplotlib, seaborn, plotly, R (ggplot2) | `viz/` |
| **Coleta** | Python asyncio + httpx, BFS sobre jogadores top-1000 | `collection/` |

---

## Arquitetura

```
collection/
  crawler.py          BFS asyncio — expande grafo de jogadores por batalhas
  api_client.py       Wrapper oficial Supercell API com rate-limit e retry
  scheduler.py        APScheduler — coleta a cada 6 horas

db/
  models.py           SQLAlchemy ORM: battles, players, current_decks
  database.py         Engine PostgreSQL com fallback NDJSON

analytics/
  win_rate.py         Win rate + Wilson 95% CI por carta, arena, trophy range
  matchup.py          Heatmap N×N carta vs carta (14.192 pares)
  synergies.py        Lift de pares de cartas no mesmo deck
  deck_recommender.py Score personalizado por inventário do jogador

backend/app/routes/
  meta.py             /api/meta/* — cards, scatter, by-trophy, by-arena, levels
  decks.py            /api/decks/* — top decks, sinergias
  player.py           /api/player/{tag}
  matchup.py          /api/matchup/* — matrix NxN, counters
  compare.py          /api/compare — radar chart
  recommend.py        /api/recommend/*
  live_meta.py        /api/live/* — meta em tempo real
  trends.py           /api/trends/* — evolução temporal com janelas configuráveis

frontend/src/pages/
  MetaDashboard.tsx   Win rates, uso, filtro por arena/troféus, quadrantes
  DecksPage.tsx       Top decks, sinergias por pares de cartas
  MatchupPage.tsx     Heatmap matchup + counters por carta
  StatsPage.tsx       Elixir × WR, crowns, trophy range, deck level
  PlayerSearch.tsx    Perfil, batalhas recentes, top cartas usadas
  ComparePage.tsx     Radar chart comparativo entre dois jogadores
  RecommendPage.tsx   Decks recomendados pelo inventário do jogador
  LiveMetaPage.tsx    Meta em tempo real por snapshots de decks
  ExplorePage.tsx     Análise exploratória com filtros de janela temporal

notebooks/
  01_eda_battles.ipynb        EDA completa das batalhas
  02_card_analysis.ipynb      Análise estatística de cartas
  03_player_profiles.ipynb    Perfis e segmentação de jogadores
  04_meta_evolution.ipynb     Evolução semanal do meta
  05_deck_archetypes.ipynb    Clustering KMeans de arquétipos de deck
```

---

## Dataset

| Métrica | Valor |
|---------|-------|
| Batalhas coletadas | **601.761** |
| Período | 1 Abr – 7 Jun 2026 |
| Cartas únicas | **121** (100% do catálogo) |
| Decks ativos (snapshots) | **5.740** |
| Duplicatas | **0** |
| Faixa de troféus | 4.187 – 15.000 |
| Semanas cobertas | 10 |

---

## Páginas do Dashboard

| # | Página | Descrição |
|---|--------|-----------|
| 1 | **Card Meta** | Win rate e uso das 121 cartas. Filtros por arena, troféus, jogos mínimos. Scatter quadrantes (Dominante / Nicho / Popular fraca / Negligenciada). |
| 2 | **Decks** | Top decks com win rate e elixir. Sinergias (lift) entre pares de cartas. |
| 3 | **Matchup** | Heatmap NxN interativo. Clique para ver counters e piores matchups com taxa de vitória. |
| 4 | **Statistics** | Curva elixir × win rate, distribuição de coroas, performance por troféus, win rate por nível de deck. |
| 5 | **Player** | Busca por tag. Perfil, batalhas recentes deck vs deck, top cartas usadas. |
| 6 | **Compare** | Radar chart em 6 dimensões entre dois jogadores. |
| 7 | **Recommender** | Decks recomendados pelo inventário. Score = win_rate × nível médio. |
| 8 | **Live Meta** | Meta em tempo real (últimas 48h). Cards e decks mais usados por liga Path of Legends. |
| 9 | **Explorar** | Análise temporal configurável (1d → 12m). Evolução win rate, destaques, tabela completa sortável. |

---

## Instalação Local

### Pré-requisitos
- Python 3.11+, Node.js 18+, Docker Desktop

### Backend

```bash
# Clone
git clone https://github.com/Gleidisonjr/royale-analytics.git
cd royale-analytics

# Ambiente Python
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt

# PostgreSQL via Docker
docker-compose up -d

# Migrar dados existentes (se houver NDJSON local)
python scripts/migrate_to_db.py

# Configurar token da API
echo "ROYALE_API_TOKEN=seu_token" > .env

# Iniciar API
cd backend
PYTHONPATH=.. python -m uvicorn app.main:app --reload --port 8002
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

### Notebooks

```bash
pip install jupyter pandas matplotlib seaborn scikit-learn plotly
jupyter notebook notebooks/
```

---

## API Reference

Base URL: `http://localhost:8002` · Docs interativas: `/docs`

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/api/meta/cards` | Win rate de todas as cartas |
| GET | `/api/meta/cards/by-trophy` | Cards filtrados por faixa de troféus |
| GET | `/api/meta/scatter` | Dados para scatter quadrantes |
| GET | `/api/decks/top` | Top decks por win rate |
| GET | `/api/decks/synergies` | Sinergias por lift estatístico |
| GET | `/api/matchup/matrix` | Heatmap matchup NxN |
| GET | `/api/matchup/counters/{id}` | Counters de uma carta específica |
| GET | `/api/player/{tag}` | Perfil completo de jogador |
| GET | `/api/compare` | Comparação entre dois jogadores |
| POST | `/api/recommend` | Decks por inventário |
| GET | `/api/live/stats` | Estatísticas ao vivo |
| GET | `/api/live/top-decks` | Decks mais usados ao vivo |
| GET | `/api/live/top-cards` | Cartas mais usadas ao vivo |
| GET | `/api/trends/summary` | Snapshot por janela temporal |
| GET | `/api/trends/cards` | Ranking de cartas por janela |
| GET | `/api/trends/evolution` | Série temporal de win rate |

---

## Variáveis de Ambiente

```env
ROYALE_API_TOKEN=     # Token API oficial (developer.clashroyale.com)
DATABASE_URL=         # postgresql://royale:royale@localhost:5432/royale
ROYALE_BATTLES_PATH=  # Caminho battles.ndjson (fallback NDJSON)
```

---

## Roadmap

- [ ] **Deploy** — Vercel (frontend) + Railway (backend + PostgreSQL)
- [ ] **Análises Python/R** — gráficos de publicação via matplotlib/seaborn/ggplot2 embutidos no Explorar
- [ ] **Hipóteses de dados** — H1: jogadores com elixir médio < 3.5 têm win rate mais alto? H2: cartas Legendárias dominam trofeus > 7k? H3: 3-crown rate varia por liga PoL?
- [ ] **ML models** — Logistic Regression vs XGBoost para previsão de resultado de batalha
- [ ] **Alertas de meta** — notificação quando win rate muda > 3% em 7 dias
- [ ] **Export relatórios** — PDF/CSV dos notebooks analíticos

---

## Histórico de Versões

Veja [CHANGELOG.md](CHANGELOG.md) para histórico completo.

| Versão | Data | Destaque |
|--------|------|----------|
| **0.6.1** | Jun 2026 | Fix imagens Live Meta + labels Path of Legends |
| **0.6.0** | Jun 2026 | Página Explorar com análise temporal |
| **0.5.0** | Jun 2026 | Live Meta (snapshots) + notebooks 04 e 05 |
| **0.4.0** | Jun 2026 | Schema expandido + 601k batalhas + notebooks 01–03 |
| **0.3.0** | Mai 2026 | Redesign light mode + PostgreSQL + Deck Recommender |
| **0.2.0** | Mai 2026 | Wilson CI + comparador + CI/CD |
| **0.1.0** | Mai 2026 | MVP: crawler BFS + dashboard React 5 páginas |

---

*Não afiliado à Supercell. Dados via [Supercell Developer API](https://developer.clashroyale.com).*
