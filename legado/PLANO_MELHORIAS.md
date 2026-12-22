# Plano de Melhorias — Royale Analytics

> Diagnóstico realizado em 02/07/2026 com leitura completa do backend, frontend e camada de dados.
> Nada foi implementado ainda — este plano aguarda aprovação.

---

## Diagnóstico resumido

### O que está bom
- Arquitetura dupla SQL/Pandas no cache é sensata: em produção calcula no Postgres, com fallback NDJSON para dev.
- Wilson score implementado corretamente (`analytics/stats_utils.py`) e aplicado nas agregações.
- Particionamento diário funciona (`partition_manager.py`) e o archive usa `DROP TABLE` de partição — eficiente.
- **O archive NÃO deleta antes de confirmar o GitHub** (`github_archive.py:320-321` — `if not day_ok: continue`). O risco de perda de dados apontado inicialmente não se confirma; se um upload falha, o dia permanece no banco e é re-tentado no dia seguinte (re-upload é idempotente via Contents API).
- `.env` NÃO está no git — o `.gitignore` cobre `.env`, `*.sql`, `*.csv`, `*.log`. Sem vazamento de credenciais no repositório.
- Idempotência de inserção via `on_conflict_do_nothing` com constraint `(battle_time, winner_tag)`.
- CI existe (compileall + pytest + build do frontend).

### Problemas reais, por gravidade

**Backend**
1. **Race condition no cache** — `cache.py:161` cria `threading.RLock()` que nunca é usado. O reload a cada 2h reatribui ~10 DataFrames um por um enquanto requests leem `cache.card_stats` etc. Uma request no meio do reload pode ver mistura de snapshot antigo/novo (dados inconsistentes entre atributos). Não crasha hoje, mas é fonte de bugs sutis e explode se aumentar workers.
2. **Zero contrato de API** — nenhum endpoint tem Pydantic response model; tudo retorna `dict`/`list[dict]` solto. O frontend duplica esses tipos à mão em `api.ts` (713 linhas), com divergências.
3. **Duplicação massiva** — `_safe()` definida 6× (utils, meta, player, decks, matchup, pol); enriquecimento de carta (`card_id → name/icon/elixir`) reimplementado em 8+ lugares, inclusive duplicado entre `cache.py` e as rotas.
4. **Rotas gigantes com SQL inline** — `trends.py` (1.286 linhas, 11 endpoints, zero docstrings), `admin.py` (719 linhas, 22 endpoints), `pol.py` (504 linhas, legada — e a PolPage do frontend nem está roteada!). Sem camada de service/repository.
5. **Tratamento de erro frágil** — `except Exception` genérico em cache/archive/rotas; `admin.py:144` vaza `str(exc)` interno para o cliente.
6. **CORS aberto** — `main.py:101` usa `allow_origins=["*"]` apesar de existir a env `ALLOWED_ORIGINS`.
7. **Testes quase inexistentes** — 3 arquivos (~50 linhas) cobrindo Wilson e sample loader. Zero testes de rotas, cache, archive, scheduler, partições. CI sem lint nem type-check.
8. **Archive sem retry/observabilidade** — falha de upload só aparece no log; nenhum alerta no `/api/admin/status`, sem backoff.

**Frontend**
9. **Erros silenciosos** — `isError` é capturado e ignorado em praticamente todas as páginas. API fora do ar = tela vazia ou loading infinito, sem mensagem.
10. **Loading states ausentes** em RecommendPage, TierListPage, PolPage, LiveMetaPage e parcialmente CardDetailPage/ComparePage.
11. **~2.800 linhas de páginas órfãs** — ExplorePage (747), PolPage (718), LiveMetaPage (357), StatsPage (278), ArchivePage (218) existem mas não têm rota em `App.tsx`. Confusão extra: a rota `/stats` renderiza `EstatisticasPage`, não `StatsPage`.
12. **Bundle único** — nenhuma rota usa `React.lazy()`; as 12+ páginas carregam juntas.
13. **EstatisticasPage com 1.587 linhas** — 12 useQuery, 5 abas, 8+ gráficos num arquivo só.
14. **Boilerplate repetido** — padrão useQuery duplicado 40+ vezes sem hooks customizados; constantes de cor/raridade redefinidas em cada página; sem toast/ErrorBoundary.
15. **Bug da sidebar mobile** — colapsada ainda ocupa 64px em telas pequenas.
16. **`@tanstack/react-table` instalada e nunca usada.**

**Dados / higiene**
17. **~3,5 GB de lixo local** — `backup_railway_*.sql` (1,5 GB), `battles_copy.csv` (1,6 GB), `collector_local.log` (432 MB), logs diversos. Não estão no git, mas poluem a pasta.
18. **Código morto** — `analytics/card_matchup.py`: `_build_matchup_records()` e `card_matchup_stats()` obsoletos; fallback `VISITED_FILE` no crawler; rota `pol.py` baseada em sistema de liga antigo.
19. **Índices insuficientes** — só índices simples (`battle_time`, tags, trophies). Faltam compostos para as queries reais de trends/PoL.
20. **Histórico de jogador não existe** — a tabela `players` sobrescreve snapshots; impossível traçar progressão real.
21. **Feature histórica bloqueada por arquitetura** — win rate por temporada exigiria ler todo o data lake do GitHub a cada request. O schema do NDJSON é suficiente, mas falta uma camada de agregados pré-computados.

---

## Plano de execução (em ordem de impacto)

### Fase 0 — Higiene ✅ CONCLUÍDA (02/07/2026)
- **0.1** ✅ Apagados ~3,5 GB: `battles_copy.csv`, `backup_railway_*.sql`, `collector_local.log` e logs da raiz.
- **0.2** ✅ Código morto removido: `card_matchup.py` enxugado para só `card_matchup_stats_optimized` (as funções `_build_matchup_records`, `build_matchup_records_fast`, `card_matchup_stats`, `matchup_matrix`, `best_counters`, `worst_matchups` não eram usadas em lugar nenhum); fallback `VISITED_FILE` do crawler removido (DB-only); `@tanstack/react-table` removida do package.json.
- **0.3** ✅ Páginas órfãs: LiveMetaPage roteada em `/live` com item "Live Meta" na sidebar; ExplorePage, StatsPage, ArchivePage e PolPage deletadas.
- **0.4** ✅ Rota `pol.py` removida por completo: arquivo deletado, router desregistrado no `main.py`, job `_pol_cache_refresh_job` removido do scheduler (o filtro `pol_league` do live_meta foi mantido — vem do crawler, não do job), endpoint `/api/admin/refresh-pol` removido, `polApi` + 7 interfaces PoL removidas do `api.ts`.
- **0.5** ✅ CORS agora usa `ALLOWED_ORIGINS` (a lista já era calculada no `main.py` mas ignorada); métodos GET/POST/OPTIONS.
- **Verificação**: `compileall` limpo · 14/14 testes pytest passando · `tsc --noEmit` sem erros · app FastAPI importa com 71 endpoints e zero rotas `/pol`. (O `vite build` não roda no sandbox Linux porque o `node_modules` tem binários Windows — rode `npm run build` na sua máquina para confirmar.)

### Fase 1 — Fundação do backend (sua prioridade nº 1)
- **1.1** ✅ (02/07/2026) Corrigir o cache: snapshot imutável (dataclass congelada) trocado atomicamente numa única atribuição — elimina a race sem custo de lock nas leituras.
  - `cache.py` reescrito: `CacheSnapshot` (frozen dataclass) montado completo em variáveis locais e publicado numa única atribuição; API antiga (`cache.card_stats` etc.) preservada via properties; thread de matchup publica via `dataclasses.replace` sob lock de escrita (não perde reload concorrente); `_lock` morto removido; `_cached`/enriquecimento agora operam antes da publicação.
  - `matchup.py`: 3 endpoints que liam `matchup_ready` e `matchup_stats` em acessos separados agora leem de um único `cache.snapshot`.
  - `admin.py`/`main.py`: status usa `cache.snapshot` (novo campo `loaded_at`); `getattr(cache, "_loaded")` → `cache.loaded`.
  - Testes: `tests/test_cache_snapshot.py` (8 testes, incl. stress de concorrência com 4 leitores + 1 escritor). Suite: 22/22.
- **1.2** Criar `schemas/` com Pydantic response models para todos os endpoints públicos + `services/cards.py` centralizando enriquecimento de carta e `_safe()` (1 definição em vez de 6).
  - ✅ **Etapa A** (02/07/2026) — padrão estabelecido com `meta.py` como exemplo:
    - Novos `app/schemas/meta.py` (15 response models, visíveis no `/docs`), `app/services/cards.py` (`enrich_cards` + `card_info` — fonte única do enriquecimento) e `app/services/meta.py` (lógica pura recebendo `CacheSnapshot` explícito — fecha a torn read residual entre `card_stats` e `cards_ref`).
    - `routes/meta.py` virou camada fina: Query params + `response_model` + chamada de service. `sort_by` virou Enum (`CardSortBy`), eliminando o `regex=` deprecado do FastAPI.
    - `response_model_exclude_unset` preserva o payload atual: campos que só existem num dos builders (ex.: `total_battles` só no pandas) continuam ausentes em vez de virar null.
    - `utils.py`: `json_safe`/`row_to_dict` públicos (aliases `_safe`/`_row_to_dict` mantidos até a Etapa B migrar as outras rotas).
    - Contrato validado byte a byte: 30 respostas de /api/meta capturadas antes/depois (snapshot real via pandas + sample e snapshot fake dos testes) — idênticas.
    - Revisão (03/07): corrigido `pct` faltante em `CollectionDistOut` (o diff byte a byte não pegou porque `/levels/collection` estava indisponível no snapshot de comparação); +7 testes de contrato — colunas wilson passam, coluna interna desconhecida **não** vaza, e os 6 endpoints restantes do meta entraram no teste de cache vazio. Suite: 69/69.
  - ✅ **Etapa B** (03/07/2026) — padrão aplicado em `decks.py`, `matchup.py`, `live_meta.py` e `player_service.py`:
    - Novos `schemas/decks.py` (3 models), `schemas/matchup.py` (10 — status, matriz, deck builder, compare, counters) e `schemas/live_meta.py` (4); `services/decks.py`, `services/matchup.py` e `services/live_meta.py` com lógica pura recebendo `CacheSnapshot` explícito. As 3 rotas viraram camada fina; decisões de status HTTP (400 do compare, 503 do counters) ficaram na rota.
    - Montagem de carta de deck agora usa `services/cards.card_info()` em todos os lugares (decks, sinergias, matriz, counters, live top-decks) — campos extras que cada payload não tinha (ex.: rarity na matriz) são descartados pelo schema, preservando o contrato.
    - `live_meta`: `POL_LEAGUE_NAMES` e `_query_decks` (SQL parametrizado) movidos para o service; `/api/live/stats` usa `response_model_exclude_unset` para manter o payload enxuto de 2 chaves quando não há dados.
    - `player_service.py`: torn read real corrigido — `_build_profile_payload` recebia `cache.card_stats` e `cache.cards_ref` em leituras separadas; agora recebe um único `snap` de `fetch_player_profile` e repassa o `ref` aos enrichers (que continuam locais de propósito: misturam dados da API live — level, count, iconUrls — com o ref, então `card_info` não cobre).
    - As 4 cópias locais restantes de `_safe` mortas (`json_safe` de `utils.py` em todo lugar); aliases `_safe`/`_row_to_dict` removidos de `utils.py` (zero usos, confirmado por grep).
    - +10 testes de contrato: deck builder ordenado (elixir, nome), compare via cache com par invertido (1 − wr), 400 sem cartas, counters (incl. "elixir não vaza" e 503 sem stats), `/api/live/stats` sem banco mantém payload de 2 chaves, ícones de sinergia, e +4 endpoints no teste parametrizado de cache vazio (matchup/cards + os 3 do live). Suite: 79/79; ruff limpo; 71 endpoints da API inalterados (decks 2, matchup 5, live 3 — conferido por contagem).
  - Restante do 1.2: rotas `player.py`/`compare.py`/`recommend.py` devolvem payloads grandes de API live — schemas para elas ficam para depois do 1.3, se valerem o custo.
- **1.3** Refatorar `trends.py` e `admin.py` em módulos service + rota fina; extrair SQL para um repositório de queries com parâmetros validados (eliminar f-strings em SQL).
- **1.4** ✅ (02/07/2026) Erros: exception handler global do FastAPI, respostas de erro padronizadas, parar de vazar `str(exc)`.
  - Novo `app/errors.py`: handlers globais para a família `RoyaleAPIError` (NotFound→404, RateLimit→429, resto→502) e catch-all 500 genérico com traceback só no log; formato `{"detail", "code"}`; headers CORS adicionados à mão no 500 (o ServerErrorMiddleware fica fora do CORSMiddleware).
  - `player.py`/`compare.py`/`recommend.py`: removidos os `HTTPException(502, str(e))` — erro upstream sobe para o handler global; 404 customizados mantidos.
  - `admin.py`: proteção **opt-in** via env `ADMIN_TOKEN` (header `X-Admin-Token`; sem a env, comportamento aberto atual é mantido); helper `_admin_error()` — detalhes/tracebacks de erro só aparecem na resposta quando o admin está protegido, senão mensagem genérica + log; corrigidos 9 pontos que vazavam `str(exc)`/traceback completo.
  - Testes: `tests/test_error_handlers.py` (11 testes).
- **1.5** ✅ (02/07/2026) Archive: retry com backoff exponencial + status da última execução exposto em `/api/admin/status`.
  - `github_archive.py`: `_push_to_github` agora usa tenacity — até 4 tentativas com backoff 2s→30s para falhas transitórias (rede, 5xx, 429, 409 com SHA rebuscado); erros definitivos (401/403/422) falham na hora. Invariante preservado: dia só é deletado do banco após todos os uploads confirmados.
  - `archive_old_battles` virou wrapper que registra `_last_run` (status ok/partial/skipped/error/running, timestamps, duração, batalhas arquivadas/deletadas, `failed_days`); exposto como campo `archive` em `GET /api/admin/status`. Em memória — zera a cada deploy.
  - Bugfix de brinde: `migrate-to-partitions` chamava `get_db_usage()` sem import e sem `engine` — `NameError` garantido ao fim de uma migração bem-sucedida.
  - Testes: `tests/test_github_archive.py` (9 testes, GitHub mockado). Suite: 42/42.
- **1.6** ✅ (02/07/2026) Testes + CI: TestClient das rotas principais com cache fake + `ruff` configurado e integrado à CI.
  - Testes: `tests/test_routes_api.py` (13 testes) — publica um `CacheSnapshot` sintético via `cache._publish()` (aproveitando o 1.1) e exercita as rotas sem banco/lifespan/rede: enriquecimento e ordenação de `/api/meta/cards`, NaN→null no JSON, filtro `min_games`, validação 422 de query params, montagem de deck completo em `/api/decks/top` (incl. `avg_elixir`), sinergias, matriz de matchup, e teste parametrizado garantindo que 10 endpoints respondem 200 com cache vazio (estado pré-primeira-coleta). Suite: 62/62.
  - Lint: novo `ruff.toml` (regras E4/E7/E9, F, I, W; py311; per-file-ignores documentados para E402 intencional em tests/scripts/cache.py); `ruff>=0.8.0` em `requirements-dev.txt`; passo "Ruff (lint)" adicionado ao job backend da CI antes do compileall.
  - 76 achados corrigidos: 16 imports mortos, 52 blocos de imports ordenados (isort), f-strings sem placeholder, one-liners `if x: y` expandidos (`player.py`), lambda→def (`card_level_stats.py`), variáveis mortas (`to_delete` em `admin.py` — economizou um COUNT(*); `ref` em `trends.py`), `import os` local redundante removido do `test-token`.
  - `mypy` ficou de fora por ora — entra melhor junto com o 1.2 (schemas Pydantic dão a base de tipos); testes do `partition_manager` também adiados para quando o módulo for refatorado no 1.3.

### Fase 2 — UX do frontend (sua prioridade nº 2)
- **2.1** Error handling global: ErrorBoundary + componente `<ErrorState onRetry>` padrão + toasts (sonner). Aplicar em todas as páginas roteadas.
- **2.2** Loading skeletons nas páginas que não têm (Recommend, TierList, CardDetail, Compare).
- **2.3** Code-splitting: `React.lazy()` por rota + Suspense fallback.
- **2.4** Hooks customizados (`useMetaCards`, `useTrends`, ...) matando o boilerplate de useQuery; modularizar `api.ts` em `lib/api/{meta,decks,player,trends,...}.ts` com tipos compartilhados.
- **2.5** Corrigir sidebar mobile (colapsada = oculta em `< md`); revisão de responsividade nas tabelas largas.
- **2.6** Quebrar `EstatisticasPage` em componentes por aba; centralizar constantes de cor/raridade num `lib/theme.ts`.

### Fase 3 — Performance de queries (barata, alto retorno)
- **3.1** Índices compostos: `(battle_time, game_mode)`, `(winner_tag, battle_time)`, `(loser_tag, battle_time)` — criados via `partition_manager` para valerem nas partições novas.
- **3.2** `EXPLAIN ANALYZE` nos endpoints de trends mais lentos e ajuste das queries (aproveitando que 1.2M linhas cabem em 3 dias de partições).

### Fase 4 — Novas features de analytics (sua prioridade nº 3)
- **4.1** **Agregados históricos pré-computados**: nova tabela pequena `card_stats_daily` (card_id, dia, uso, vitórias, jogos) preenchida pelo próprio job de archive *antes* de dropar a partição. Custo: ~poucos MB/mês no Railway — cabe folgado no limite de $20. Backfill único lendo o data lake do GitHub (Abr–Jun já tem schema suficiente, verificado).
- **4.2** Endpoint + página "Evolução do Meta": win rate e uso de carta ao longo do tempo, comparação entre temporadas, com gráficos de linha.
- **4.3** **Progressão de jogador**: tabela leve `player_history` (tag, trophies, pol_league, collected_at) com INSERT em vez de UPDATE — habilita gráfico de progressão real.

### Estimativa de esforço relativo
Fase 0: pequena · Fase 1: grande (o coração da reescrita) · Fase 2: média/grande · Fase 3: pequena · Fase 4: média

### Restrições respeitadas
- Custo: nenhuma fase adiciona serviço pago; agregados diários são KB/dia no Postgres existente.
- Archive antes de deletar: preservado e reforçado (retry + status).
- Cloud only: tudo roda no Railway; testes rodam na CI do GitHub.

---

## Decisões que preciso de você antes de começar

1. **Páginas órfãs**: PolPage, LiveMetaPage, ExplorePage, StatsPage, ArchivePage — quais rotear e quais deletar?
2. **Rota `pol.py` legada**: reescrever para o sistema de ranked atual ou remover por enquanto?
3. **Limpeza dos 3,5 GB locais**: posso apagar os dumps/csv/logs antigos, ou prefere mover para outra pasta primeiro?
4. **Ordem**: sugiro Fase 0 → 1 → 2 → 3 → 4, mas posso inverter 2 e 3 se preferir ver resultado visual antes.
