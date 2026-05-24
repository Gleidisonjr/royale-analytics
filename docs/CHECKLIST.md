# Checklist — Portfólio Royale Analytics

Use como lista de verificação antes de enviar o link a recrutadores.

## Repositório GitHub

- [x] Repositório inicializado com histórico legível (commits por camada)
- [x] `.gitignore` exclui `.env` e NDJSON grande
- [x] `README.md` com narrativa, arquitetura e quick start
- [x] `CHANGELOG.md` mantido
- [x] Repositório público no GitHub (`gh repo create` / push)
- [ ] Badge CI verde — requer token com escopo `workflow`; copiar `docs/ci-workflow.yml`
- [ ] Release `v0.1.0` com notas

## Dados e reprodutibilidade

- [x] `data/raw/README.md` explica como gerar dados
- [x] `.env.example` sem secrets
- [ ] Script `Makefile` ou `scripts/setup.ps1` (opcional)
- [ ] Amostra pública 10k linhas em `data/sample/` (futuro)

## Produto (demo local)

- [x] Contagem de batalhas dinâmica na UI
- [ ] Testar cold start: API sobe e carrega ~500k linhas
- [ ] Matchup: loading até `matchup_ready`
- [ ] Busca de jogador com tag válida (requer token)

## Documentação para agentes / você

- [x] `docs/HANDOFF.md`
- [x] `.cursor/rules/` (contexto + DS + docs)
- [x] `docs/ROADMAP.md`
- [x] `docs/PORTFOLIO_TIPS.md`

## Portfólio externo

- [ ] 3 screenshots no README
- [ ] Link “Live demo” (após deploy)
- [ ] Seção no CV/LinkedIn com bullets de impacto
- [ ] 1 notebook publicado ou link Colab

## Qualidade de código

- [x] CI: build frontend + compile Python
- [ ] Testes pytest mínimos (loader, win rate em sample)
- [ ] Pre-commit (ruff/black) — opcional

---

**Última revisão:** 2026-05-24
