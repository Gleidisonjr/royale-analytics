# Amostra versionada (~10k batalhas)

Subset do `battles.ndjson` completo para **desenvolvimento, CI e clones rápidos** sem rodar o crawler.

| Arquivo | Linhas | Uso |
|---------|--------|-----|
| `battles_sample.ndjson` | 10.000 | pytest, dev local, GitHub Actions |

## Regenerar (requer dataset completo local)

```bash
python scripts/extract_sample.py -n 10000
```

## Forçar sample na API

```powershell
$env:ROYALE_BATTLES_PATH = "data/sample/battles_sample.ndjson"
cd backend
uvicorn app.main:app --reload --port 8000
```

Ou copie para `.env`:

```env
ROYALE_BATTLES_PATH=data/sample/battles_sample.ndjson
```
