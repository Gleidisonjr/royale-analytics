# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).  
Atualize este arquivo a cada PR/commit relevante no portfólio.

## [Unreleased]

### Added
- Intervalos de confiança **Wilson 95%** em stats de cartas (Meta tabela).
- Analytics e API de **win rate por nível de carta** + deck avg level.
- Página **Comparar** com radar chart (`/api/compare`).
- `scripts/fetch_level_sample.py` — amostra com níveis via API.
- Testes `test_wilson.py`, `test_card_levels.py`.

### Changed
- Sample atualizada (~3k batalhas com `winner_card_levels` / `loser_card_levels`).
- `player` refatorado para `player_service.py`.

### Added
- Repositório **privado** no GitHub.
- Amostra versionada 10k (`data/sample/`) + `ROYALE_BATTLES_PATH`.
- `scripts/setup.ps1`, `scripts/extract_sample.py`, pytest (7 testes).
- Notebook `notebooks/01_eda_meta.ipynb`.
- `docs/VALIDATION.md`, `docs/CV_BULLETS.md`, checklist atualizado.

### Changed
- Deploy adiado para fase final do projeto (ROADMAP).
- CI com pytest; workflow em `.github/workflows/ci.yml`.

### Added (anterior)
- Repositório GitHub: https://github.com/Gleidisonjr/royale-analytics (privado)
- Contagem dinâmica de batalhas na navbar/footer (API `/api/meta/summary`).
- `.env.example`, política de dados em `data/raw/README.md`.

### Changed
- Copy da API e UI: de "300k+" fixo para contagem real (500k+ no dataset local).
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
