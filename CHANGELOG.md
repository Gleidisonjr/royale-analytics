# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).  
Atualize este arquivo a cada PR/commit relevante no portfólio.

## [0.3.0] - 2026-05-30

### Added
- **`CardImage` component** — imagem de carta com badge de elixir overlay no canto, badge de nível colorido (amarelo ≥14, verde ≥11) e tooltip hover com nome + elixir.
- **`DeckRow` component** — exibe 8 cartas em linha, reutilizável entre Decks, Recommend e Player.
- **Deck Recommender** — `analytics/deck_recommender.py` + rota `POST /api/recommend` e `GET /api/recommend/player/{tag}`; score = win_rate × (0.7 + 0.3 × avg_level/16).
- **Página Recomendar** — busca decks viáveis pela tag do jogador, mostrando win rate, nível médio e score personalizado.
- **Camada PostgreSQL** — `db/models.py` + `db/database.py` com SQLAlchemy; fallback automático para NDJSON se DB offline.
- **docker-compose.yml** — postgres:16-alpine com healthcheck para ambiente local.
- **`scripts/migrate_to_db.py`** — migra `battles.ndjson` → PostgreSQL com `INSERT ON CONFLICT DO NOTHING`.
- **`backend/app/utils.py`** — `_safe()` e `_row_to_dict()` compartilhados entre rotas (elimina DRY violation).

### Changed
- **DecksPage redesign** — cards 48px com elixir overlay, substituindo pills menores; botão "Copiar" chave do deck.
- **PlayerSearch batalhas** — battle card mostra deck do adversário lado a lado com ícone `Swords`; top cartas em grid visual.
- **ComparePage** — adiciona seção de cartas favoritas de cada jogador antes do radar.
- **RecommendPage** — usa `CardImage` com badge de nível do inventário do jogador.
- **Crawler** — coleta 3 tipos por visita: `battles.ndjson`, `players.ndjson`, `current_decks.ndjson`.
- **data_loader** — estratégia dual: PostgreSQL primary com fallback para NDJSON.
- **card_level_stats** — corrige retorno de `numpy.bool_` → `bool` nativo para evitar erro de serialização Pydantic.

### Fixed
- `levels/status` retornando 500 por `numpy.bool_` não serializável pelo Pydantic/FastAPI.

## [0.2.0] - 2026-05-27

### Added
- Intervalos de confiança **Wilson 95%** em stats de cartas (Meta tabela).
- Analytics e API de **win rate por nível de carta** + deck avg level.
- Página **Comparar** com radar chart (`/api/compare`).
- `scripts/fetch_level_sample.py` — amostra com níveis via API.
- Testes `test_wilson.py`, `test_card_levels.py`.
- Repositório **privado** no GitHub.
- Amostra versionada 10k (`data/sample/`) + `ROYALE_BATTLES_PATH`.
- `scripts/setup.ps1`, `scripts/extract_sample.py`, pytest (7 testes).
- Notebook `notebooks/01_eda_meta.ipynb`.
- `docs/VALIDATION.md`, `docs/CV_BULLETS.md`.
- Contagem dinâmica de batalhas na navbar/footer (API `/api/meta/summary`).

### Changed
- Sample atualizada (~3k batalhas com `winner_card_levels` / `loser_card_levels`).
- CI com pytest; workflow em `.github/workflows/ci.yml`.
- Copy da API e UI: de "300k+" fixo para contagem real (500k+).
- Footer: "API oficial Supercell" em vez de RoyaleAPI.

## [0.1.0] - 2026-05-24

### Added
- Pipeline `collection/` + `analytics/` (pandas).
- API FastAPI com cache, matchup em background, scheduler 6h.
- Dashboard React: Meta, Decks, Matchup, Stats, Jogador.
- Scripts `viz/` para gráficos estáticos.
- `docs/HANDOFF.md` para continuidade entre ferramentas de IA.

[Unreleased]: https://github.com/Gleidisonjr/royale-analytics/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Gleidisonjr/royale-analytics/releases/tag/v0.1.0
