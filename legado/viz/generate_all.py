"""Gera e salva todos os gráficos do projeto."""
import sys

sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent.parent))
sys.stdout.reconfigure(encoding="utf-8")

import matplotlib

matplotlib.use("Agg")  # headless (sem janela)

from analytics.data_loader import battles_summary, load_battles
from viz.card_charts import (
    plot_crown_distribution,
    plot_elixir_efficiency,
    plot_meta_scatter,
    plot_top_cards_winrate,
    plot_winrate_by_trophy,
)

print("Carregando dataset...")
df = load_battles()
battles_summary(df)
print()

print("Gerando gráficos...")
plot_top_cards_winrate(df, n=20, min_games=200)
plot_top_cards_winrate(df, n=15, min_games=100, trophy_range="9-12k")
plot_top_cards_winrate(df, n=15, min_games=100, trophy_range="12k+")
plot_meta_scatter(df, min_games=200)
plot_winrate_by_trophy(df, top_n_cards=15, min_games=100)
plot_crown_distribution(df)
plot_elixir_efficiency(df)

print("\nTodos os gráficos gerados em data/processed/")
