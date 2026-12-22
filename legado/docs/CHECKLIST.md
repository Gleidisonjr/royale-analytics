# Checklist — Portfólio Royale Analytics

Use antes de enviar a recrutadores. **Deploy adiado** até o projeto estar finalizado.

## Repositório GitHub

- [x] Repositório inicializado com histórico legível (commits por camada)
- [x] **Repositório privado** no GitHub
- [x] `.gitignore` exclui `.env` e NDJSON grande
- [x] `README.md` com narrativa, arquitetura e quick start
- [x] `CHANGELOG.md` mantido
- [x] Release `v0.1.0` com notas
- [x] Badge CI verde (GitHub Actions: pytest + build)
- [ ] Tornar público **somente** quando portfólio estiver pronto para divulgação

## Dados e reprodutibilidade

- [x] `data/raw/README.md` explica como gerar dados
- [x] `.env.example` sem secrets + `ROYALE_BATTLES_PATH`
- [x] `scripts/setup.ps1`
- [x] Amostra **10k** em `data/sample/battles_sample.ndjson` (versionada)
- [x] `scripts/extract_sample.py` para regenerar amostra

## Produto (demo local)

- [x] Contagem dinâmica de batalhas na UI
- [x] Cold start validado com **sample** (`docs/VALIDATION.md`)
- [x] Matchup `ready: true` na amostra
- [x] Intervalos Wilson 95% na tabela Meta
- [x] Win rate por nível de carta (quando NDJSON tem `*_card_levels`)
- [x] Página **Comparador** de jogadores (radar, API live)
- [ ] Cold start com **500k** completo (validação manual local)
- [ ] Busca de jogador com tag válida (requer `ROYALE_API_TOKEN`)

## Documentação

- [x] `docs/HANDOFF.md`
- [x] `.cursor/rules/` (handoff, DS, docs)
- [x] `docs/ROADMAP.md`
- [x] `docs/PORTFOLIO_TIPS.md`
- [x] `docs/VALIDATION.md`
- [x] `docs/CV_BULLETS.md`
- [x] `notebooks/01_eda_meta.ipynb`

## Portfólio externo

- [ ] 3 screenshots em `docs/assets/` (captura manual local)
- [ ] ~~Link Live demo~~ → **fase final** (deploy só ao concluir projeto)
- [x] Bullets CV/LinkedIn em `docs/CV_BULLETS.md`
- [ ] Publicar notebook ou export PDF do EDA

## Qualidade de código

- [x] CI definido (`.github/workflows/ci.yml` + espelho em `docs/`)
- [x] Testes pytest mínimos (`tests/test_analytics_sample.py`) — 7 testes
- [ ] Pre-commit (ruff/black) — opcional

---

**Última revisão:** 2026-05-24  
**Próximo marco:** screenshots + CI verde + features fase 2 (ROADMAP)
