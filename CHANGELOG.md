# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).  
Versioning segue [Semantic Versioning](https://semver.org/lang/pt-BR/).

---

## [0.6.1] - 2026-06-07

### Fixed
- **Live Meta — imagens dos decks:** endpoint `GET /api/live/top-decks` agora enriquece cada carta com `icon_url`, `elixir` e `rarity` via `cards_ref`. Frontend usa `deck.deck_cards` em vez de array com `icon_url: ""` hardcoded.
- **Live Meta — labels PoL:** substituiu abreviação "PoL:" por "Path of Legends:" no card de deck e adicionou subtítulo explicativo no painel de distribuição da sidebar.
- **Meta Dashboard — by-trophy sem imagens:** endpoint `/api/meta/cards/by-trophy` não enriquecia `icon_url` nem `elixir`; ambos adicionados seguindo padrão das demais rotas.

### Changed
- Backend migrado da porta 8001 para 8002 (resolução de conflito com Kaspersky).
- CORS atualizado para incluir `localhost:8002`; proxy Vite ajustado.

---

## [0.6.0] - 2026-06-07

### Added
- **Página Explorar (`/explore`):** dashboard de análise exploratória com seletor de janela temporal (1d · 7d · 15d · 30d · 3m · 6m · 9m · 12m).
  - 4 stat cards: batalhas no período, elixir médio do vencedor, coroas médias, taxa de 3 coroas.
  - Destaque visual: carta mais usada e carta com maior win rate (com ícone).
  - Line chart de evolução do win rate das top 8 cartas ao longo do tempo.
  - Tabela sortável de todas as cartas: win rate · usage rate · aparições · elixir · raridade.
- **Backend `/api/trends/`:** 3 novos endpoints:
  - `GET /api/trends/summary` — snapshot estatístico para a janela selecionada.
  - `GET /api/trends/cards` — ranking de cartas com stats calculados da janela.
  - `GET /api/trends/evolution` — série temporal por dia/semana para top-N cartas.
- **`api.ts`:** tipos `TrendsSummary`, `TrendCard`, `TrendEvolution`, `TrendSeries`, `trendsApi` namespace.

---

## [0.5.0] - 2026-06-06

### Added
- **Página Live Meta (`/live`):** meta em tempo real a partir de snapshots de decks coletados.
  - Aba Cards: top 30 cartas mais usadas com ícones, barras de progresso, filtro de trofeus e liga PoL.
  - Aba Decks: top 20 decks mais usados agrupados por composição normalizada.
  - Sidebar: estatísticas gerais e distribuição completa de ligas Path of Legends.
  - Filtros: janela de tempo (6h–168h), troféus mínimos, liga PoL específica.
- **Backend `/api/live/`:** rotas `stats`, `top-cards`, `top-decks` consumindo tabela `current_decks`.
- **Notebook `04_meta_evolution.ipynb`:** win rate semanal das top 10 cartas, volatilidade, heatmap temporal.
- **Notebook `05_deck_archetypes.ipynb`:** clustering KMeans em vetores one-hot de cartas + PCA 2D para visualização de arquétipos.

---

## [0.4.0] - 2026-06-06

### Added
- **Schema expandido:** novas colunas em `battles` — `winner_starting_trophies`, `loser_starting_trophies`, `winner_elixir_avg`, `loser_elixir_avg`, `winner_card_levels`, `loser_card_levels`, `winner_deck_names`, `loser_deck_names`.
- **Leaderboard seeds:** top-1000 jogadores do ladder como sementes para o crawler BFS.
- **Perfis de jogador mais ricos:** `pol_last_league`, `pol_best_league`, `pol_best_trophies`, `season_trophies`, `cards_collection`, `favourite_card_id` adicionados à tabela `players`.
- **Notebooks 01–03:** `01_eda_battles.ipynb`, `02_card_analysis.ipynb`, `03_player_profiles.ipynb`.
- **Auditoria de dados:** `scripts/audit_db.py` — valida integridade, duplicatas, IDs desconhecidos, distribuição temporal.

### Changed
- Crawler BFS atualizado para persistir `deck_names` direto na coleta.
- `data_loader.py` refatorado: PostgreSQL first com fallback NDJSON.

### Stats
- **601.761 batalhas** coletadas (1 Abr – 7 Jun 2026), 121 cartas, 0 duplicatas.

---

## [0.3.0] - 2026-05-30

### Added
- **Redesign visual completo** — light mode profissional (Linear/Vercel aesthetic).
  - Design system `index.css`: custom properties oklch, tokens semânticos, purple `#7c3aed` primário.
  - Sidebar colapsável (220px ↔ 64px) + top bar 56px + `framer-motion` page transitions.
- **shadcn/ui v4** (new-york): Button, Input, Badge, Tabs, Select, Skeleton, Tooltip, Card, Separator, Progress.
- **Componentes UI:** `StatCard`, `CardImage`, `WinRateCell`, `ElixirGem`, `PageHeader`, `RarityBadge`, `WinRateBar`, `MetaScatter`.
- **Deck Recommender** — `analytics/deck_recommender.py` + `POST /api/recommend`; score = win_rate × nível médio.
- **Camada PostgreSQL** — `db/models.py`, `db/database.py` (SQLAlchemy), `docker-compose.yml`.
- **`scripts/migrate_to_db.py`** — migra `battles.ndjson` → PostgreSQL com upsert.

### Changed
- Todas as 7 páginas reescritas em light mode: Meta · Decks · Matchup · Stats · Jogador · Comparar · Recomendar.
- Path alias `@/*` → `./src/*` em tsconfig e vite.config.

---

## [0.2.0] - 2026-05-27

### Added
- **Wilson 95% CI** em win rate de cartas.
- **Win rate por nível de carta** — análise P2W + rota `/api/meta/levels/cards`.
- **Página Comparar** — radar chart comparativo entre dois jogadores.
- **Testes** — `test_wilson.py`, `test_card_levels.py`; CI via GitHub Actions (`pytest`).
- **Docs:** `docs/VALIDATION.md`, `docs/CV_BULLETS.md`.

### Changed
- Navbar/footer com contagem dinâmica de batalhas via `/api/meta/summary`.

---

## [0.1.0] - 2026-05-24

### Added
- Pipeline inicial: `collection/` (crawler BFS asyncio), `analytics/` (pandas engine).
- API FastAPI com cache em memória, matchup em background, APScheduler (coleta a cada 6h).
- Dashboard React: Meta · Decks · Matchup (heatmap NxN) · Stats · Jogador.
- Scripts `viz/` para gráficos estáticos matplotlib.
- Primeira coleta: ~50k batalhas ladder.

---

[0.6.1]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Gleidisonjr/royale-analytics/releases/tag/v0.1.0
