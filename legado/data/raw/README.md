# Dados brutos (não versionados no Git)

Arquivos gerados pelo crawler. **Não entram no GitHub** (`.gitignore`) por tamanho (~400+ MB em `battles.ndjson`).

## Como gerar localmente

1. Crie um token em [developer.clashroyale.com](https://developer.clashroyale.com).
2. Na raiz do projeto, crie `.env`:

   ```env
   ROYALE_API_TOKEN=seu_token_aqui
   ```

3. Baixe referência de cartas (se ainda não existir):

   ```bash
   python collection/fetch_reference.py
   ```

4. Execute o crawler:

   ```bash
   python collection/crawler.py 50000
   ```

   Para escala de portfólio (~500k batalhas), use `500000` (demora horas; respeite rate limits da API).

## Artefatos esperados

| Arquivo | Descrição |
|---------|-----------|
| `battles.ndjson` | Uma batalha Ladder por linha (JSON) |
| `players.ndjson` | Snapshot de perfil por visita BFS |
| `current_decks.ndjson` | Deck atual no momento da visita |
| `visited_tags.txt` | Tags já processadas |
| `crawler.log` | Log da última execução |

## Uso na API

O backend (`backend/app/cache.py`) carrega `battles.ndjson` na inicialização e pré-computa agregados em memória.
