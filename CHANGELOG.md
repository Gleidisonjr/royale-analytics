# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/).  
Atualize este arquivo a cada PR/commit relevante no portfólio.

## [Unreleased]

### Added
- Repositório GitHub: https://github.com/Gleidisonjr/royale-analytics
- Workflow CI em `docs/ci-workflow.yml` (ativar após escopo `workflow` no PAT).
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
