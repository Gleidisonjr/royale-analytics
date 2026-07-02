"""
Exporta o banco Railway para um arquivo SQL restaurável localmente.
Exporta tabelas: battles, players, active_decks, analytics_cache
"""
import psycopg2
import sys
import os
from datetime import datetime

RAILWAY_URL = "postgresql://postgres:vXcARxvqoHjFcYlAMbwMLGQsBCrcALDv@yamabiko.proxy.rlwy.net:35695/railway"

TIMESTAMP = datetime.now().strftime("%Y%m%d_%H%M")
OUTFILE = os.path.join(os.path.dirname(__file__), f"../backup_railway_{TIMESTAMP}.sql")

TABLES = ["battles", "players", "active_decks", "analytics_cache"]

def quote_val(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return str(v)
    s = str(v).replace("\\", "\\\\").replace("'", "''")
    return f"'{s}'"

def export_table(cur, f, table):
    print(f"  Exportando {table}...", flush=True)
    cur.execute(f"SELECT COUNT(*) FROM {table}")
    total = cur.fetchone()[0]
    if total == 0:
        print(f"    {table}: vazio, pulando.")
        return 0

    cur.execute(f"SELECT * FROM {table} LIMIT 0")
    cols = [d[0] for d in cur.description]
    col_list = ", ".join(f'"{c}"' for c in cols)

    f.write(f"\n-- {table} ({total} rows)\n")
    f.write(f"TRUNCATE TABLE {table} CASCADE;\n")

    batch = 500
    offset = 0
    exported = 0
    while True:
        cur.execute(f'SELECT * FROM "{table}" LIMIT {batch} OFFSET {offset}')
        rows = cur.fetchall()
        if not rows:
            break
        vals_block = ",\n  ".join(
            "(" + ", ".join(quote_val(v) for v in row) + ")"
            for row in rows
        )
        f.write(f"INSERT INTO {table} ({col_list}) VALUES\n  {vals_block};\n")
        exported += len(rows)
        offset += batch
        print(f"    {exported}/{total}", end="\r", flush=True)

    print(f"    {table}: {exported} rows exportadas.      ")
    return exported

print(f"Conectando ao Railway...")
conn = psycopg2.connect(RAILWAY_URL, connect_timeout=30)
conn.autocommit = True
cur = conn.cursor()

print(f"Exportando para: {OUTFILE}")
with open(OUTFILE, "w", encoding="utf-8") as f:
    f.write("-- Royale Analytics — Railway DB Export\n")
    f.write(f"-- Gerado em: {datetime.now().isoformat()}\n")
    f.write("SET client_encoding = 'UTF8';\n")
    f.write("SET standard_conforming_strings = on;\n\n")

    for table in TABLES:
        try:
            export_table(cur, f, table)
        except Exception as e:
            print(f"  AVISO: {table} — {e}")

cur.close()
conn.close()

size_mb = os.path.getsize(OUTFILE) / 1024 / 1024
print(f"\nExportacao concluida!")
print(f"Arquivo: {OUTFILE}")
print(f"Tamanho: {size_mb:.1f} MB")
