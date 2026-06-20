# Railway — Otimização de Custo

## Situação atual (~$9/mês)

| Serviço | RAM | Custo estimado |
|---|---|---|
| API (FastAPI) | 512 MB | ~$5/mês |
| PostgreSQL | 400 MB | ~$4/mês |
| Collector (redundante) | 256 MB | ~$2-3/mês |
| Frontend (nginx estático) | 256 MB | ~$1/mês |
| **Total** | | **~$12/mês** |

## Por que o Collector é redundante

O serviço `collector` roda `collector/main.py` a cada 3 horas.  
O serviço `api` **já tem o mesmo crawler interno** via APScheduler (`DISABLE_SCHEDULER=false`).  
Os dois estão coletando dados ao mesmo tempo — é desperdício.

## Ação: Remover o Collector do Railway (economiza ~$2-3/mês)

### Passo 1 — No Railway Dashboard

1. Vá em **railway.app** → projeto `royale-analytics`
2. Clique no serviço **Collector**
3. Vá em **Settings** → **Danger Zone** → **Delete Service**
4. Confirme a exclusão

### Passo 2 — Garantir variáveis no serviço API

No serviço **API**, verifique/adicione as variáveis:

```
DISABLE_SCHEDULER=false          ← garante que o crawler roda no API
CRAWL_DELTA=2000                 ← batalhas por ciclo (conservador)
CRAWL_INTERVAL_HOURS=3           ← coleta a cada 3 horas
FIRST_CRAWL_DELAY_MINUTES=5      ← aguarda 5 min após startup
KEEP_DAYS=3                      ← mantém 3 dias de batalhas
ROYALE_API_TOKEN=<seu token>     ← token da API Supercell
GITHUB_TOKEN=<seu token>         ← para arquivar batalhas antigas
GITHUB_ARCHIVE_REPO=Gleidisonjr/royale-analytics-data
DB_SIZE_LIMIT_MB=7500            ← volume real ~8.5GB; 7.5GB = 88% seguro
ARCHIVE_THRESHOLD_PCT=80
```

### Resultado esperado

| Serviço | RAM | Custo estimado |
|---|---|---|
| API (FastAPI + scheduler) | 512 MB | ~$5/mês |
| PostgreSQL | 400 MB | ~$4/mês |
| Frontend (nginx) | 256 MB | ~$1/mês |
| **Total** | | **~$10/mês** |

Economia: **~$2-3/mês** (~$24-36/ano).

## Redução adicional: PostgreSQL RAM

Se o banco não estiver acima de 80% de uso:

1. No Railway → serviço **PostgreSQL** → **Settings** → **Resources**
2. Reduza RAM de 400 MB → 256 MB
3. Economiza mais ~$1-2/mês

**Atenção**: Só faça isso se o banco estiver estável. RAM baixa pode causar OOM kills.

## Opção extrema: frontend gratuito (Vercel/Netlify)

Se quiser economizar ainda mais:
1. Deploy do frontend no **Vercel** (gratuito)
2. Remova o serviço Frontend do Railway
3. Economia: ~$1/mês extra

O Vercel suporta React/Vite nativamente e é grátis para projetos de portfólio.
