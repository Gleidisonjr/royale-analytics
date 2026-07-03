import sys

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent.parent))

from analytics.card_stats import top_cards
from analytics.data_loader import battles_summary, load_battles
from analytics.deck_stats import crown_distribution, elixir_win_rate

print("=== DATASET ===")
df = load_battles()
battles_summary(df)

print()
print("=== TOP 10 CARTAS (min 100 jogos) ===")
top = top_cards(df, n=10, min_games=100)
for _, r in top.iterrows():
    bar = "#" * int(r["win_rate"] * 30)
    name = r["card_name"]
    wr   = r["win_rate"]
    ur   = r["usage_rate"]
    n    = r["games_played"]
    print(f"  {name:<22} WR={wr:.1%}  usage={ur:.1%}  n={n:,}  {bar}")

print()
print("=== DISTRIBUICAO DE COROAS ===")
crowns = crown_distribution(df)
for _, r in crowns.iterrows():
    bar = "#" * int(r["pct"] * 40)
    c   = int(r["crowns"])
    pct = r["pct"]
    print(f"  {c} coroas: {pct:.1%}  {bar}")

print()
print("=== ELIXIR MEDIO vs WIN RATE ===")
elixir = elixir_win_rate(df)
for _, r in elixir.iterrows():
    mid = r["elixir_mid"]
    wr  = r["win_rate"]
    g   = r["games"]
    print(f"  elixir ~{mid:.1f}  WR={wr:.1%}  jogos={g:,}")
