# Royale Analytics — Handoff (Claude Code → Cursor)

Documento de continuidade para agentes e desenvolvedores. Atualizado em **2026-05-24** a partir do código no disco, do `crawler.log` e da memória do Claude Code (`~/.claude/projects/.../memory/`).

**Repositório:** privado em https://github.com/Gleidisonjr/royale-analytics (tornar público só na fase final).  
**Transcript completo (não colar no chat — muito grande):**  
`%USERPROFILE%\.claude\projects\C--Users-dopamine-Desktop-Projetos-Royale-Analytics\afcdd338-5408-4af8-8f3d-05f4c5f9ff7b.jsonl`

---

## Objetivo do projeto

Portfólio profissional de **Data Engineering + Data Science + Frontend**: analytics de Clash Royale com dados **cruos da API oficial Supercell**, win rates e meta **calculados in-house** (não vêm prontos na API). Diferencial: rigor estatístico + dashboard com boa UX/storytelling.

**API de dados:** [developer.clashroyale.com](https://developer.clashroyale.com) — a RoyaleAPI pública foi descontinuada; o projeto usa `api.clashroyale.com`.

---

## Estado atual (dados)

Última linha útil do `data/raw/crawler.log` (crawler **finalizado** na meta):

| Artefato | Contagem / tamanho | Notas |
|----------|-------------------|--------|
| `battles.ndjson` | **~500.214** batalhas · **~422 MB** | Dataset principal (local, gitignored) |
| `data/sample/battles_sample.ndjson` | **10.000** · **~8 MB** | Versionado — dev/CI |
| `players.ndjson` | **~9.850** perfis · **~9 MB** | Populado pelo crawler BFS |
| `current_decks.ndjson` | **~8.987** decks · **~3 MB** | Snapshot de deck atual por visita |
| `visited_tags.txt` | **~0,3 MB** | Tags já visitadas no BFS |
| `data/reference/cards.json` | Referência de cartas | Usado para nomes, elixir, ícones |

**UI:** navbar/footer usam contagem dinâmica via `/api/meta/summary` (`formatBattleCount`); fallback `500k+` se API offline.

**Insight de meta (válido no snapshot ~296k; revalidar após reload do cache):**  
`avg_elixir_loser` (~3,804) > `avg_elixir_winner` (~3,769) — decks mais baratos tendem a vencer com mais frequência no recorte analisado.

---

## Arquitetura implementada

```
collection/     →  data/raw/*.ndjson  →  analytics/  →  backend/ (cache + API)  →  frontend/
viz/            →  gráficos estáticos (matplotlib/plotly)
```

| Camada | Status | Caminho |
|--------|--------|---------|
| Coleta (BFS) | ✅ Rodou até 500k; scheduler +5k/6h | `collection/crawler.py`, `api_client.py` |
| Storage NDJSON | ✅ Em uso | `data/raw/` |
| Storage PostgreSQL | 📋 Planejado (`requirements.txt` tem SQLAlchemy) | Não integrado ao fluxo principal |
| Analytics pandas | ✅ | `analytics/*.py` |
| API FastAPI | ✅ | `backend/app/` |
| Dashboard React | ✅ 5 páginas | `frontend/src/` |
| Notebooks / R / ML | 📋 Pendente | Ver backlog |

### Coleta (`collection/crawler.py`)

- BFS a partir de seeds por país + clãs (troféus mínimos configuráveis).
- Por jogador: battlelog → `battles.ndjson`, perfil → `players.ndjson`, deck atual → `current_decks.ndjson`, tags de oponentes → fila.
- Default CLI: `TARGET_BATTLES = 50_000`; execução recente usou meta **500_000**.
- Scheduler (`backend/app/scheduler.py`): **+5.000** batalhas a cada **6h** e `cache.load()` ao terminar (requer `apscheduler`).

### Analytics

- Entrada: `analytics/data_loader.py` → `load_battles()`, `load_cards_ref()`.
- Qualidade: `analytics/data_quality.py` (`run_full_audit` no startup).
- Stats: `card_stats.py`, `deck_stats.py`, matchup: `card_matchup.py` (`card_matchup_stats_optimized` — acumulação em dict, evita DataFrame gigante).

### Backend (`backend/app/`)

- Porta **8000**, CORS para `localhost:5173` e `3000`.
- **Cache em memória** (`cache.py`): carrega NDJSON, pré-computa agregados no startup.
- **Matchup:** thread em background após load; flag `matchup_ready` nas rotas.
- Rotas montadas em `main.py`:

| Prefixo | Endpoints principais |
|---------|----------------------|
| `/api/meta` | `summary`, `cards`, `scatter`, `cards/by-arena`, `cards/by-trophy`, `arenas`, `crowns`, `elixir` |
| `/api/decks` | `top`, `synergies` |
| `/api/matchup` | `status`, `matrix`, `counters/{card_id}` |
| `/api/player` | `{tag}` (live API + cache de referência) |

### Frontend (`frontend/`)

- **Vite 8** + **React 19** + **Tailwind 4** + **Recharts** + **TanStack Query**.
- Proxy: `/api` → `http://localhost:8000` (`vite.config.ts`).
- Páginas (`App.tsx`): **Meta**, **Decks**, **Matchup**, **Stats**, **Jogador**.
- Cliente HTTP tipado: `frontend/src/lib/api.ts`.

---

## Variáveis de ambiente

Arquivo `.env` na raiz do projeto (já existe — **não commitar**):

```env
ROYALE_API_TOKEN=<token Supercell Developer Portal>
ROYALE_API_BASE_URL=https://api.clashroyale.com/v1   # opcional, default no código
```

Sem token: crawler e rota `/api/player` falham; leitura de NDJSON + cache ainda funciona se os arquivos existirem.

---

## Como rodar localmente

```powershell
# Raiz do repo
cd "c:\Users\dopamine\Desktop\Projetos\Royale Analytics"
pip install -r requirements.txt

# API (reload)
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Frontend (outro terminal)
cd frontend
npm install
npm run dev
# → http://localhost:5173  (docs OpenAPI: http://localhost:8000/docs)
```

**Primeiro startup:** carregar ~500k linhas no pandas pode levar vários minutos + RAM elevada; matchup termina depois em background (~30s+ dependendo do hardware; escala com N de batalhas).

### Crawler manual

```powershell
cd collection
python crawler.py 500000   # ou outro target
```

---

## Backlog priorizado

Atualizar este bloco conforme o projeto evolui.

### Curto prazo (produto / consistência)

- [x] Atualizar textos UI: contagem dinâmica de batalhas (navbar, footer).
- [x] README, CHANGELOG, ROADMAP, CHECKLIST, repositório Git.
- [ ] Validar páginas com cache frio: Meta, Matchup (esperar `matchup_ready`), Stats, Player.
- [ ] Screenshots no README e deploy demo (Vercel + Railway).

### Médio prazo (analytics / features)

- [ ] Analytics com **nível de carta** e segmentação Path of Legends (dados já no battlelog).
- [ ] Página **Comparador de jogadores** (dois tags, radar chart).
- [ ] **Meta snapshot temporal** (`analytics/meta_snapshot.py` existe — integrar UI).
- [ ] Clustering de arquétipos de deck (k-means) — planejado no escopo original.

### Longo prazo (portfólio “completo”)

- [ ] Jupyter notebooks (storytelling científico).
- [ ] Gráficos R / ggplot2 (`viz/` parcialmente iniciado).
- [ ] ML: Logistic Regression vs XGBoost para **P(deck A vence deck B)** — deixado explicitamente por último.
- [ ] Deploy: **Vercel** + **Railway** — **somente na fase final** (projeto completo).
- [ ] PostgreSQL + Redis (arquitetura original) — opcional se NDJSON + cache em memória bastarem para demo.

---

## Decisões de design (manter)

1. **Win rates próprios** — crawler em escala + pandas; não confiar em sites terceiros.
2. **Cache em memória** — dados atualizados pelo crawler/scheduler, não tempo real por request.
3. **Matchup em background** — não bloquear startup da API; frontend deve tratar `ready: false`.
4. **Output duplo** — notebooks para rigor + dashboard para UX (quando notebooks existirem).
5. **Production-ready** — tipagem no frontend, rotas REST claras, auditoria de qualidade nos dados.

---

## Continuidade no Cursor (sem estourar tokens)

1. Ler **este arquivo** no início da sessão (regra em `.cursor/rules/`).
2. Para histórico do Claude Code: usar MCP **claude-mem** (`search` / `timeline` com `project="Royale Analytics"`) — não anexar o `.jsonl` inteiro.
3. Código e `data/raw/` são a fonte de verdade; memória em `~/.claude/.../memory/project_state.md` pode estar desatualizada em contagens.

### Mensagem modelo para retomar trabalho

```
Continua o Royale Analytics a partir de docs/HANDOFF.md.
Prioridade: [ex.: corrigir UI 500k / testar matchup / comparador de jogadores].
```

---

## Estrutura de arquivos (referência rápida)

```
Royale Analytics/
├── analytics/          # pandas, matchup, qualidade
├── backend/app/        # FastAPI, cache, scheduler, routes
├── collection/         # crawler, api_client
├── data/
│   ├── raw/            # battles, players, decks (NDJSON)
│   └── reference/      # cards.json
├── docs/
│   └── HANDOFF.md      # este arquivo
├── frontend/src/       # React app
├── requirements.txt
├── viz/                # scripts de visualização
└── .env                # secrets (local only)
```

---

## Changelog deste handoff

| Data | Mudança |
|------|---------|
| 2026-05-24 | Criação inicial; contagens do crawler (500k batalhas, 9,8k perfis, 9k decks); correção vs memória Claude (296k / players vazios). |
| 2026-05-24 | Git + README portfólio + UI dinâmica + docs/CHECKLIST/PORTFOLIO_TIPS + CI. |
