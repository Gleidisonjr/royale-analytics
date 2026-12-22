> **Versão anterior do projeto**, guardada como registro. Era uma aplicação com API em FastAPI, banco PostgreSQL no Railway e
> painel em React na Vercel. Os serviços pagos foram desligados; a análise atual está na raiz do repositório e roda sem servidor.
> Os caminhos citados abaixo são relativos a esta pasta.

# Royale Analytics

**Plataforma de Data Science aplicada ao Clash Royale** — análise de 3.26M+ batalhas reais coletadas via API oficial da Supercell.

🔗 **[royale-analytics.vercel.app](https://royale-analytics.vercel.app)** · [API Docs](https://api-production-c53d.up.railway.app/docs) · [LinkedIn](https://www.linkedin.com/in/gleidisonjr/) · [GitHub](https://github.com/Gleidisonjr)

---

## O que é este projeto?

Clash Royale é um jogo mobile competitivo com 100M+ jogadores. Cada partida envolve dois jogadores escolhendo um deck de 8 cartas (de 168 disponíveis) e tentando destruir a torre do adversário.

Royale Analytics coleta batalhas do ladder competitivo, armazena em PostgreSQL e calcula métricas de meta-game com rigor estatístico — o mesmo tipo de análise aplicado em esportes profissionais.

## Funcionalidades

| Módulo | Descrição |
|---|---|
| **Card Meta** | Win rate e popularidade por faixa de troféus, com Wilson CI |
| **Matchup Matrix** | Confrontos diretos carta vs carta calculados sobre milhões de batalhas |
| **Tier List** | Classificação S/A/B/C/D por win rate estatístico |
| **Card Counters** | Melhores counters para cada carta do meta |
| **Top Decks** | Decks mais vitoriosos por faixa de troféus |
| **Card Trending** | Risers e fallers — cartas que subiram/caíram no meta hoje |
| **Perfil de Jogador** | Deck atual, histórico, coleção e arquétipo de jogo (#TAG) |
| **Deck Recommender** | Sugestão de deck otimizada para o nível de carta do jogador |
| **Análises / Hipóteses** | 15+ hipóteses: elixir, arquétipos, vantagem de nível, diversidade do meta |
| **Live Meta** | Snapshots ao vivo do meta competitivo |
| **Card Levels** | Impacto do nível da carta no win rate |
| **Compare** | Comparação de dois jogadores lado a lado |

## Stack técnica

```
Backend:    Python 3.12 · FastAPI · SQLAlchemy · APScheduler · psycopg2
Database:   PostgreSQL (Railway) · 3.26M+ batalhas indexadas
Frontend:   React 18 · TypeScript · Vite · TanStack Query · Recharts · shadcn/ui
Infra:      Railway (API + DB) · Vercel (Frontend) · ~$5/mês total
Dados:      Supercell API oficial · Crawler BFS próprio
```

## Arquitetura

```
Supercell API
     │
     ▼
Crawler BFS (Python)          ← coleta partidas de jogadores via busca em largura
     │
     ▼
PostgreSQL (Railway)          ← 3.26M+ batalhas, indexadas por tempo e troféus
     │
     ▼
FastAPI + SQLAlchemy          ← 30+ endpoints REST, analytics via SQL puro
     │
     ▼
React + TanStack Query        ← SPA com cache inteligente, dark/light mode
     │
     ▼
Vercel CDN                    ← deploy automático via GitHub
```

### Decisões técnicas relevantes

- **Analytics via SQL puro** — sem carregar dados em pandas em produção; queries otimizadas com window functions e CTEs
- **Wilson Confidence Interval** — ranking de cartas com CI ao invés de win rate bruto (mais robusto para amostras pequenas)
- **Cache em memória no startup** — FastAPI pré-computa e cacheia os resultados das queries mais pesadas; refresh a cada 2h
- **BFS Crawler** — explora o grafo social de jogadores via lista de adversários de cada batalha; maximiza cobertura sem repetição
- **Custo ~$5/mês** — Railway Hobby (API + PostgreSQL) + Vercel free tier; sem overhead de infraestrutura desnecessária

## Rodando localmente

### Pré-requisitos
- Python 3.11+
- Node.js 18+
- Docker (para PostgreSQL local)

### Backend

```bash
# Sobe o banco de dados local
docker compose -f docker-compose.local.yml up -d

# Instala dependências
cd backend
pip install -r requirements.txt

# Roda a API
uvicorn app.main:app --reload --port 8002
```

### Frontend

```bash
cd frontend

# Instala dependências
npm install

# Cria o arquivo de ambiente
echo "VITE_API_URL=http://localhost:8002/api" > .env.local

# Roda o servidor de desenvolvimento
npm run dev
```

Acesse: `http://localhost:5173`

## Estrutura do repositório

```
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app, CORS, lifespan, scheduler
│   │   ├── cache.py         # Cache em memória com SQL analytics
│   │   └── routes/          # meta, decks, player, matchup, trends, ...
│   ├── analytics/
│   │   └── sql_analytics.py # Queries SQL para win rate, matchup, sinergias
│   ├── collection/          # Crawler BFS + integração Supercell API
│   └── db/                  # SQLAlchemy models + migrations
├── frontend/
│   ├── src/
│   │   ├── pages/           # 16 páginas (MetaDashboard, PlayerSearch, ...)
│   │   ├── components/      # Charts, UI primitives, skeletons
│   │   └── lib/api.ts       # Client axios com todos os endpoints tipados
│   └── vite.config.ts
└── docker-compose.local.yml
```

## Autor

**Gleidison Jr** — desenvolvedor focado em Data Science e engenharia de software.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-gleidisonjr-0a66c2?style=flat&logo=linkedin)](https://www.linkedin.com/in/gleidisonjr/)
[![GitHub](https://img.shields.io/badge/GitHub-Gleidisonjr-181717?style=flat&logo=github)](https://github.com/Gleidisonjr)

---

*Not affiliated with Supercell. Clash Royale is a trademark of Supercell Oy.*
