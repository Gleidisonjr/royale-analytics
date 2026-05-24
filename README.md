# Royale Analytics

[![CI](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml/badge.svg)](https://github.com/Gleidisonjr/royale-analytics/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)

Plataforma de **analytics e ciência de dados** para **Clash Royale**, construída como projeto de portfólio. Coleta batalhas reais via API oficial Supercell, calcula win rates, sinergias e matchups **in-house** (a API não entrega essas métricas prontas) e expõe tudo em um dashboard interativo.

> Repositório **privado** no GitHub durante o desenvolvimento. Deploy público apenas na fase final do projeto.

---

## Demonstração

| Camada | Stack | Porta |
|--------|-------|-------|
| Dashboard | React 19, TypeScript, Vite, Tailwind 4, Recharts | `5173` |
| API | FastAPI, pandas, cache em memória | `8000` |
| Dados | NDJSON (~500k batalhas ladder, local) | `data/raw/` |
| Coleta | Python asyncio, httpx, BFS | `collection/` |

**Páginas:** Meta · Decks · Matchup (heatmap) · Stats · Busca de jogador

---

## Por que este projeto importa (narrativa de dados)

1. **Problema de negócio:** jogadores e criadores de conteúdo precisam entender o meta (cartas fortes, counters, elixir) com evidência, não só opinião.
2. **Desafio técnico:** a Supercell API retorna eventos brutos (battlelog), não agregados estatísticos.
3. **Solução:** crawler em escala + engine analítica própria + camada de serving com cache.
4. **Insight publicável:** no recorte atual, elixir médio dos vencedores tende a ser **menor** que o dos perdedores — decks mais enxutos performam melhor no ladder analisado.

---

## Arquitetura

```mermaid
flowchart LR
  API[Supercell API] --> Crawler[collection/crawler BFS]
  Crawler --> Raw[data/raw NDJSON]
  Raw --> Pandas[analytics/]
  Pandas --> Cache[backend cache]
  Cache --> FastAPI[FastAPI :8000]
  FastAPI --> React[React :5173]
```

Documentação detalhada: [`docs/HANDOFF.md`](docs/HANDOFF.md) · Roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md)

---

## Quick start

### Pré-requisitos

- Python 3.11+
- Node.js 20+
- Token em [developer.clashroyale.com](https://developer.clashroyale.com)

### 1. Ambiente

```bash
git clone https://github.com/Gleidisonjr/royale-analytics.git
cd royale-analytics
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # preencha ROYALE_API_TOKEN
```

### 2. Dados

Os arquivos brutos completos **não** estão no Git (~400 MB). Clone rápido usa amostra versionada:

```bash
# Amostra 10k já incluída — API usa automaticamente se raw/ não existir
# Ou force:
# ROYALE_BATTLES_PATH=data/sample/battles_sample.ndjson
```

Dataset completo — gere localmente:

```bash
python collection/fetch_reference.py
python collection/crawler.py 50000   # escala portfólio: 500000
python scripts/extract_sample.py -n 10000   # regenerar sample
```

Ver [`data/raw/README.md`](data/raw/README.md) e [`data/sample/README.md`](data/sample/README.md).

Setup automatizado (Windows):

```powershell
.\scripts\setup.ps1 -UseSample
```

### 3. API + Dashboard

```bash
# Terminal 1
cd backend
uvicorn app.main:app --reload --port 8000

# Terminal 2
cd frontend
npm install
npm run dev
```

Abra http://localhost:5173 — OpenAPI: http://localhost:8000/docs

---

## Endpoints principais

| Grupo | Exemplos |
|-------|----------|
| Meta | `GET /api/meta/summary`, `/cards`, `/scatter` |
| Decks | `GET /api/decks/top`, `/synergies` |
| Matchup | `GET /api/matchup/matrix`, `/counters/{card_id}` |
| Player | `GET /api/player/{tag}` |

---

## Estrutura do repositório

```
├── analytics/       # Estatísticas, matchup, qualidade
├── backend/         # FastAPI + scheduler
├── collection/      # Crawler e cliente API
├── data/
│   ├── raw/         # NDJSON (gitignored)
│   └── reference/   # cards.json
├── docs/            # HANDOFF, ROADMAP, checklist
├── frontend/        # Dashboard React
├── viz/             # Gráficos estáticos
└── requirements.txt
```

---

## Competências demonstradas

| Área | Evidência no repo |
|------|-------------------|
| Engenharia de dados | Crawler BFS, NDJSON, rate limit, scheduler |
| Ciência de dados | Win rate, sinergias, matchup, bins de troféus |
| Engenharia de software | API REST tipada, cache, frontend modular |
| Comunicação | Dashboard UX, docs, CHANGELOG |

---

## Roadmap e contribuição

- Próximos passos: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Histórico de mudanças: [`CHANGELOG.md`](CHANGELOG.md)
- Checklist de portfólio: [`docs/CHECKLIST.md`](docs/CHECKLIST.md)

---

## Licença e aviso legal

MIT — ver [LICENSE](LICENSE). Projeto **não afiliado** à Supercell. Dados sujeitos aos termos da API oficial.

---

## Autor

**Gleidisonjr** — portfólio de Analista / Cientista de Dados  
[GitHub](https://github.com/Gleidisonjr)
