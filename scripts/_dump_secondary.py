"""Exporta tabelas secundárias (players, active_decks) — cursor separado por tabela."""
import psycopg2, os
from datetime import datetime

RAILWAY_URL = "postgresql://postgres:vXcARxvqoHjFcYlAMbwMLGQsBCrcALDv@yamabiko.proxy.rlwy.net:35695/railway"
OUTFILE = os.path.join(os.path.dirname(__file__), "../backup_railway_secondary.sql")

def quote_val(v):
    if v is None: return "NULL"
    if isinstance(v, bool): return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"

def export_table(table):
    conn = psycopg2.connect(RAILWAY_URL, connect_timeout=30)
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute(f"SELECT COUNT(*) FROM {table}")
    total = cur.fetchone()[0]
    print(f"  {table}: {total} rows")
    if total == 0:
        cur.close(); conn.close()
        return ""

    cur.execute(f"SELECT * FROM {table} LIMIT 0")
    cols = [d[0] for d in cur.description]
    col_list = ", ".join(f'"{c}"' for c in cols)

    lines = [f"\n-- {table} ({total} rows)\nTRUNCATE TABLE {table} CASCADE;\n"]
    batch, offset = 500, 0
    while True:
        cur.execute(f'SELECT * FROM "{table}" LIMIT {batch} OFFSET {offset}')
        rows = cur.fetchall()
        if not rows: break
        vals = ",\n  ".join("(" + ", ".join(quote_val(v) for v in r) + ")" for r in rows)
        lines.append(f"INSERT INTO {table} ({col_list}) VALUES\n  {vals};\n")
        offset += batch
        print(f"    {offset}", end="\r", flush=True)

    cur.close(); conn.close()
    print(f"    {table}: OK")
    return "".join(lines)

with open(OUTFILE, "w", encoding="utf-8") as f:
    f.write("SET client_encoding = 'UTF8';\nSET standard_conforming_strings = on;\n")
    for t in ["players", "active_decks"]:
        try: f.write(export_table(t))
        except Exception as e: print(f"  ERRO {t}: {e}")

print(f"Arquivo: {OUTFILE} ({os.path.getsize(OUTFILE)/1024/1024:.1f} MB)")
