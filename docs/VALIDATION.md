# Validação local — 2026-05-24

Testes executados com **amostra 10k** (`ROYALE_BATTLES_PATH=data/sample/battles_sample.ndjson`).

## Pytest

```
7 passed
```

Cobertura: loader, win rate bounds, crown distribution, cards ref.

## API (cold start sample)

| Check | Resultado |
|-------|-----------|
| `GET /` | `status: online`, `battles_loaded: 10000` |
| `GET /api/matchup/status` | `ready: true` (após thread background) |
| Tempo startup | ~5s (sample) vs ~minutos (500k local) |

## Frontend

- Build produção: `npm run build` OK
- Dev server: `http://localhost:5173` (validar visualmente no browser local)

## Dataset completo (~500k)

Pendente validação manual quando usar `data/raw/battles.ndjson` sem `ROYALE_BATTLES_PATH`:

- [ ] Startup API + memória RAM suficiente
- [ ] Matchup background completa
- [ ] Todas as 5 páginas carregam sem timeout

## Screenshots para README

Capturar localmente (browser MCP não renderizou React neste ambiente):

1. Meta — scatter + tabela
2. Matchup — heatmap
3. Decks — top decks

Salvar em `docs/assets/` e referenciar no README.

Comando sugerido após `.\scripts\setup.ps1 -UseSample`:

```powershell
cd backend; uvicorn app.main:app --port 8000
cd frontend; npm run dev
```
