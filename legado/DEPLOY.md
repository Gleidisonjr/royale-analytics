# Deploy

## Arquitetura

```
GitHub Actions (zero custo)
├── crawl.yml          — coleta a cada 6h → royale-analytics-data (NDJSON.GZ)
└── build-analytics.yml— reconstrói JSONs de analytics 1x/dia

Railway (só a API)
└── Service: api       (FastAPI — Dockerfile.api)
    └── lê data/analytics/ do GitHub no startup

Frontend (Vercel / Railway static)
└── frontend/          (React/Vite)
```

A coleta e o processamento rodam **gratuitamente** no GitHub Actions.  
A API Railway apenas serve cache lido do GitHub — sem banco, sem collector.

---

## Passo a passo

### 1. Criar conta e projeto na Railway

Acesse [railway.app](https://railway.app) e crie um novo projeto vazio.

### 2. Adicionar o PostgreSQL

No projeto Railway, clique em **+ Add a Service → Database → PostgreSQL**.  
Copie a variável `DATABASE_URL` gerada — você vai usar nos dois serviços.

### 3. Adicionar o serviço `api`

1. **+ Add a Service → GitHub Repo** → selecione este repositório
2. Em **Settings → Build**:
   - Dockerfile Path: `Dockerfile.api`
3. Em **Variables**, adicione:
   ```
   DATABASE_URL=<cole o valor do PostgreSQL>
   ROYALE_API_TOKEN=<seu token>
   DISABLE_SCHEDULER=true
   ```
4. Railway vai gerar uma URL pública para a API (ex: `https://royale-api-xxx.up.railway.app`)

### 4. Adicionar o serviço `collector`

1. **+ Add a Service → GitHub Repo** → mesmo repositório
2. Em **Settings → Build**:
   - Dockerfile Path: `Dockerfile.collector`
3. Em **Variables**, adicione:
   ```
   DATABASE_URL=<mesmo valor do PostgreSQL>
   ROYALE_API_TOKEN=<seu token>
   CRAWL_DELTA=10000
   CRAWL_INTERVAL_HOURS=3
   ```
4. Este serviço **não tem porta pública** — só roda o crawler em background.

### 5. Primeiro deploy

Após adicionar as variáveis, faça redeploy dos dois serviços.  
O collector vai:
1. Conectar ao banco e criar as tabelas
2. Rodar a primeira coleta imediatamente
3. Continuar coletando a cada 3h automaticamente

---

## Monitoramento

- **Logs da api**: Railway → serviço api → Deployments → View Logs
- **Logs do collector**: Railway → serviço collector → Deployments → View Logs
- **Banco**: Use qualquer cliente PostgreSQL com a `DATABASE_URL` do Railway

## Desenvolvimento local

```bash
# Sobe banco + api + collector localmente via Docker Compose
docker compose up --build

# Só o banco (para desenvolver sem Docker completo)
docker compose up postgres
```

Crie um `.env` a partir do `.env.example` com seu token antes de rodar.

## Custos estimados

| Recurso | Plano | Custo |
|---|---|---|
| PostgreSQL | Railway Hobby | ~$0–5/mês (500MB grátis) |
| API service | Railway Hobby | ~$5/mês |
| Collector service | Railway Hobby | ~$5/mês |
| **Total** | | **~$10–15/mês** |

O free tier da Railway ($5 crédito) cobre parcialmente. Para uso contínuo 24/7, o plano Hobby (~$20/mês) é o mais adequado.
