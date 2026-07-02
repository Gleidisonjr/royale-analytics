"""
Exporta battles do Railway usando COPY TO STDOUT (formato CSV nativo do PG).
Evita problemas de JSON escaping que afetam INSERT statements.
"""
import psycopg2, os, sys

RAILWAY_URL = "postgresql://postgres:vXcARxvqoHjFcYlAMbwMLGQsBCrcALDv@yamabiko.proxy.rlwy.net:35695/railway"
LOCAL_URL   = "postgresql://royale:royale123@localhost:5432/royale_analytics"
OUTFILE     = os.path.join(os.path.dirname(__file__), "../battles_copy.csv")

# ── Exporta do Railway ──────────────────────────────────────────────────────
print("Conectando ao Railway...", flush=True)
src = psycopg2.connect(RAILWAY_URL, connect_timeout=30)
src.autocommit = True
cur_src = src.cursor()

cur_src.execute("SELECT COUNT(*) FROM battles")
total = cur_src.fetchone()[0]
print(f"Total de batalhas no Railway: {total:,}", flush=True)

print(f"Exportando para {OUTFILE}...", flush=True)
with open(OUTFILE, "wb") as f:
    cur_src.copy_expert("COPY battles TO STDOUT WITH (FORMAT CSV, HEADER true)", f)

size_mb = os.path.getsize(OUTFILE) / 1024 / 1024
print(f"Export concluido: {size_mb:.1f} MB", flush=True)
cur_src.close()
src.close()

# ── Importa no local ────────────────────────────────────────────────────────
print("\nConectando ao banco local...", flush=True)
dst = psycopg2.connect(LOCAL_URL, connect_timeout=10)
dst.autocommit = True
cur_dst = dst.cursor()

print("Criando tabela battles se nao existir...", flush=True)
cur_dst.execute("""
    CREATE TABLE IF NOT EXISTS battles (
        id            BIGSERIAL,
        battle_time   TIMESTAMP WITHOUT TIME ZONE NOT NULL,
        arena_id      INTEGER,
        arena_name    TEXT,
        game_mode     TEXT,
        player_tag    TEXT,
        player_trophies INTEGER,
        player_crowns INTEGER,
        result        SMALLINT,
        my_deck       JSONB,
        opp_deck      JSONB,
        my_elixir_avg REAL,
        PRIMARY KEY (id, battle_time)
    ) PARTITION BY RANGE (battle_time)
""")

# Cria partição para os dados importados (últimos 30 dias para segurança)
cur_dst.execute("""
    CREATE TABLE IF NOT EXISTS battles_import
    PARTITION OF battles
    FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')
""")

print("Limpando dados existentes...", flush=True)
cur_dst.execute("TRUNCATE TABLE battles CASCADE")

print(f"Importando {OUTFILE}...", flush=True)
with open(OUTFILE, "rb") as f:
    cur_dst.copy_expert("COPY battles FROM STDIN WITH (FORMAT CSV, HEADER true)", f)

cur_dst.execute("SELECT COUNT(*) FROM battles")
count = cur_dst.fetchone()[0]
print(f"\nImport concluido! {count:,} batalhas no banco local.", flush=True)

cur_dst.close()
dst.close()
