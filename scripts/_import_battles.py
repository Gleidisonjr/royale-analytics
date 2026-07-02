import psycopg2
import sys

LOCAL = "postgresql://royale:royale123@localhost:5432/royale_analytics"
CSV = r"C:\Users\dopamine\Desktop\Projetos\Royale Analytics\battles_copy.csv"

# Column order from Railway's CSV export (confirmed from header)
COLS = "id,battle_time,arena_id,arena_name,game_mode,winner_tag,winner_starting_trophies,winner_trophy_change,winner_crowns,winner_deck,winner_deck_names,winner_elixir_avg,winner_card_levels,loser_tag,loser_starting_trophies,loser_trophy_change,loser_crowns,loser_deck,loser_deck_names,loser_elixir_avg,loser_card_levels"

print("Connecting to local DB...")
conn = psycopg2.connect(LOCAL)
conn.autocommit = False
cur = conn.cursor()

print("Truncating local battles table...")
cur.execute("TRUNCATE TABLE battles RESTART IDENTITY CASCADE")

print(f"Importing {CSV} ...")
sys.stdout.flush()

with open(CSV, "r", encoding="utf-8", newline="") as f:
    cur.copy_expert(
        f"COPY battles ({COLS}) FROM STDIN WITH (FORMAT CSV, HEADER true)",
        f
    )

conn.commit()

cur.execute("SELECT COUNT(*) FROM battles")
count = cur.fetchone()[0]
print(f"Done. battles rows: {count}")
cur.close()
conn.close()
