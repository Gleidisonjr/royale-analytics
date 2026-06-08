# Royale Analytics

Data analytics platform for Clash Royale — tracks meta trends, deck performance, player stats, and card matchups using a continuously updated battle database.

Built as a full-stack portfolio project: autonomous data collection, a Python analytics backend, and a React dashboard.

---

## Features

| Page | Description |
|------|-------------|
| **Meta Dashboard** | Win rates by card, trophy filter, full card table |
| **Decks** | Top decks ranked by win rate, archetype filter |
| **Matchup** | NxN heatmap showing card-vs-card win rates |
| **Stats** | Elixir × win rate curve, crown distribution, deck level analysis |
| **Path of Legends** | PoL-specific meta, leaderboard, top cards and decks |
| **Player Lookup** | Live player profile, recent battle history |
| **Player Compare** | Side-by-side stats for two players with radar chart |
| **Deck Recommender** | Suggest decks based on a player's card collection |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Railway (Pro)                        │
│                                                          │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐  │
│  │  Frontend   │    │     API     │    │  Collector  │  │
│  │  (nginx)    │───▶│  (FastAPI)  │    │ (APScheduler│  │
│  │  React/Vite │/api│  port 8000  │    │  continuous)│  │
│  └─────────────┘    └──────┬──────┘    └──────┬──────┘  │
│                             │                  │         │
│                      ┌──────▼──────────────────▼──────┐  │
│                      │        PostgreSQL (Railway)     │  │
│                      └────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘

External: Clash Royale API (developer.clashroyale.com)
          ← Collector polls continuously, respecting rate limits
```

---

## Tech Stack

**Frontend**
- React 19 + TypeScript + Vite 8
- Tailwind CSS v4, Shadcn/ui (new-york), Framer Motion
- Recharts, TanStack Query, TanStack Table, Axios

**Backend**
- FastAPI + Uvicorn
- SQLAlchemy 2.0 + PostgreSQL (psycopg2)
- Pandas, NumPy, SciPy, scikit-learn
- APScheduler

**Collector**
- Standalone Python asyncio service (no FastAPI)
- httpx + tenacity (retry with backoff)
- BFS crawler seeded from PoL leaderboards and top clan rankings

**Infrastructure**
- Railway Pro (3 services: frontend, api, collector)
- Docker multi-stage builds
- Static outbound IPs for Clash Royale API whitelisting

---

## Local Development

### Prerequisites

- Python 3.11+
- Node.js 20+
- PostgreSQL 15+

### Backend

```bash
pip install -r requirements-api.txt
cp .env.example .env
# Edit .env: set DATABASE_URL and ROYALE_API_TOKEN

cd backend
uvicorn app.main:app --reload --port 8002
```

### Collector

```bash
pip install -r requirements-collector.txt

# Single cycle
RUN_ONCE=true python -m collector.main

# Continuous
python -m collector.main
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# http://localhost:5173 — proxies /api → localhost:8002
```

---

## Environment Variables

### API service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `ROYALE_API_TOKEN` | Yes | — | Clash Royale API key |
| `DISABLE_SCHEDULER` | No | `false` | Disable built-in scheduler (set `true` when collector runs separately) |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173,...` | Comma-separated CORS origins |
| `CACHE_RELOAD_HOURS` | No | `2` | How often the API reloads analytics from DB |
| `PORT` | No | `8000` | Uvicorn port |

### Collector service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `ROYALE_API_TOKEN` | Yes | — | Clash Royale API key |
| `CRAWL_DELTA` | No | `10000` | Battles to collect per cycle |
| `CRAWL_INTERVAL_HOURS` | No | `3` | Hours between cycles (ignored when `CRAWL_CONTINUOUS=true`) |
| `CRAWL_CONTINUOUS` | No | `false` | Restart immediately after each cycle for maximum collection speed |
| `RUN_ONCE` | No | `false` | Exit after one cycle (useful for CI) |

### Frontend service

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `API_URL` | Yes | — | Internal URL of the API service, e.g. `http://api.railway.internal:8000` |

---

## Deploy on Railway

### 1. Fork the repo

```bash
git clone https://github.com/Gleidisonjr/royale-analytics.git
```

### 2. Create a Railway project

Add a **PostgreSQL** plugin from the Railway dashboard.

### 3. Add three services pointing to this repo

| Service | Dockerfile path |
|---------|----------------|
| `api` | `Dockerfile.api` |
| `collector` | `Dockerfile.collector` |
| `frontend` | `Dockerfile.frontend` |

### 4. Set environment variables

**api:** `DATABASE_URL`, `ROYALE_API_TOKEN`, `DISABLE_SCHEDULER=true`, `ALLOWED_ORIGINS=https://your-frontend.up.railway.app`

**collector:** `DATABASE_URL`, `ROYALE_API_TOKEN`, `CRAWL_CONTINUOUS=true`, `CRAWL_DELTA=25000`

**frontend:** `API_URL=http://api.railway.internal:8000`

### 5. Enable Static Outbound IPs (Pro plan required)

In each service: **Settings → Networking → Enable Static IPs**.

Add the displayed IPs to your API key at [developer.clashroyale.com](https://developer.clashroyale.com).

### 6. Deploy

Railway auto-deploys on every push to `main`.

---

## Data Collection

The collector uses a BFS strategy seeded from Path of Legends global/regional leaderboards and top clan rankings across multiple regions. It respects the Clash Royale API rate limit (10 req/s) via tenacity backoff on 429 responses. With `CRAWL_CONTINUOUS=true` it runs around the clock.

---

## License

MIT
