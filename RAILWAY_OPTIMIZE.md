# Arquitetura $5/mês — Royale Analytics

## Visão Geral

```
RAILWAY HOBBY ($5/mês) — Portfolio público
  └── API FastAPI (256 MB)        ~$2-3/mês
  └── PostgreSQL (3 dias, ~200MB) ~$1-2/mês
  [sem Collector] [sem Frontend]

VERCEL (gratuito) — Frontend React
  └── VITE_API_URL → URL da API no Railway

LOCAL (gratuito) — Dataset completo
  └── PostgreSQL: 2.4M+ batalhas (arquivo)
  └── Collector: CRAWL_CONTINUOUS=true
  └── API: http://localhost:8002 (dev)
```

**Total Railway: ~$2-4/mês → dentro do crédito de $5 do Hobby**

---

## Passo a Passo

### 1. Railway Dashboard — Deletar Collector

1. Acesse **railway.app** → projeto `royale-analytics`
2. Clique no serviço **Collector**
3. **Settings → Danger Zone → Delete Service**

Economia: ~$2/mês

---

### 2. Railway Dashboard — Mover Frontend para Vercel

**No Railway:** delete o serviço **Frontend** (nginx estático)

**No Vercel (vercel.com):**
1. "New Project" → importar o repo do GitHub (pasta `frontend`)
2. **Root Directory**: `frontend`
3. **Build Command**: `npm run build`
4. **Output Directory**: `dist`
5. **Environment Variables** (obrigatório):
   ```
   VITE_API_URL=https://<sua-url-api>.up.railway.app
   ```
6. Deploy

Economia Railway: ~$1/mês

---

### 3. Railway Dashboard — Atualizar variáveis da API

No serviço **API**, confirmar/atualizar:

```env
DISABLE_SCHEDULER=false
CRAWL_DELTA=500
CRAWL_INTERVAL_HOURS=6
FIRST_CRAWL_DELAY_MINUTES=5
KEEP_DAYS=3
DB_SIZE_LIMIT_MB=500
```

> Com essas configurações o Railway coleta ~500 batalhas a cada 6h de forma autônoma.
> O banco nunca passa de ~200MB (3 dias × ~50k batalhas/dia).

---

### 4. Railway Dashboard — Reduzir RAM da API

No serviço **API**:
1. **Settings → Resources**
2. RAM: `512 MB` → `256 MB`

Economia: ~$1-2/mês

---

### 5. Railway — Trocar para Hobby Plan

1. **Settings → General → Plan**
2. Cancelar Pro ($20)
3. Ativar Hobby ($5 base + $5 crédito incluso)

> O uso real após as otimizações (~$2-4/mês) fica dentro do crédito de $5.

---

### 6. Local — Rodar Collector Contínuo

Para crescer o dataset local enquanto o computador estiver ligado:

```bat
scripts\start-collector-win.bat
```

Ou direto no terminal:
```bash
cd "Royale Analytics"
CRAWL_CONTINUOUS=true CRAWL_DELTA=100000 PYTHONIOENCODING=utf-8 python collector/main.py
```

---

## Resultado Esperado

| Serviço         | Onde       | Custo       |
|-----------------|------------|-------------|
| API FastAPI     | Railway    | ~$2-3/mês   |
| PostgreSQL      | Railway    | ~$1-2/mês   |
| Frontend React  | Vercel     | **Grátis**  |
| Collector       | Local      | **Grátis**  |
| Dataset arquivo | Local      | **Grátis**  |
| **Total**       |            | **~$3-5/mês** |

---

## Diferença: Portfolio vs Dataset Local

| | Railway (público) | Local (arquivo) |
|--|--|--|
| Batalhas | ~100k (3 dias) | 2.4M+ (crescendo) |
| Atualização | Autônoma (6h/ciclo) | Contínua |
| Objetivo | Portfolio ao vivo | Dataset ML/análise |
| Custo | ~$3-5/mês | $0 |
