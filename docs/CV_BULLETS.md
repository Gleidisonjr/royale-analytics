# Bullets para CV / LinkedIn

Copie e adapte (português ou inglês):

---

**Royale Analytics** — Clash Royale Data Platform (projeto pessoal)

- Projetei pipeline ETL assíncrono (BFS) ingerindo **500k+** partidas ranked via API REST Supercell, com rate limiting e expansão por grafo de oponentes.
- Implementei engine analítica em **Python/pandas**: win rate por carta, sinergias, distribuição de coroas e matriz carta×carta (matchup) com otimização de memória.
- Expus métricas via **FastAPI** com cache pré-computado, scheduler de ingestão (+5k/6h) e contrato OpenAPI documentado.
- Construí dashboard **React/TypeScript** (Recharts) com 5 views analíticas, filtros por troféus e busca de jogador.
- Garanti reprodutibilidade: amostra **10k** versionada, **pytest**, CI GitHub Actions e notebook EDA.

Stack: Python, pandas, FastAPI, React, TypeScript, NDJSON, asyncio, APScheduler.

---

**Versão EN (opcional):**

- Built an async BFS ETL pipeline ingesting 500k+ ranked Clash Royale battles from the official Supercell API.
- Developed a pandas analytics engine (win rates, synergies, card matchup matrix) served through a cached FastAPI layer.
- Shipped a React/TypeScript dashboard with five analytical views; reproducible via versioned 10k sample, pytest, and GitHub Actions CI.
