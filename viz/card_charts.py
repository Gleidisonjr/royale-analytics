"""
Gráficos de análise de cartas — win rate, usage, meta scatter.
"""

from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np
import seaborn as sns
import pandas as pd

from analytics.card_stats import top_cards, usage_vs_winrate, card_win_rate_by_trophy
from analytics.data_loader import load_battles, load_cards_ref
from viz.style import (
    apply_theme, add_watermark,
    ROYALE_GOLD, ROYALE_BLUE, ROYALE_RED, ROYALE_GREEN,
    ROYALE_GRAY, ROYALE_LIGHT, PALETTE, CARD_RARITY_COLORS,
)

OUT_DIR = Path(__file__).parent.parent / "data" / "processed"


def plot_top_cards_winrate(
    df: pd.DataFrame | None = None,
    n: int = 20,
    min_games: int = 200,
    trophy_range: str | None = None,
    save: bool = True,
) -> plt.Figure:
    """
    Gráfico de barras horizontais: Top N cartas por win rate.
    Cor indica raridade. Linha vertical em 50% (baseline).
    """
    apply_theme()
    df = df if df is not None else load_battles()
    ref = load_cards_ref()

    stats = top_cards(df, n=n, min_games=min_games, trophy_range=trophy_range)
    stats = stats.iloc[::-1]  # invertido para maior WR no topo

    rarities = [ref.get(str(row["card_id"]), {}).get("rarity", "unknown")
                for _, row in stats.iterrows()]
    colors = [CARD_RARITY_COLORS.get(r, ROYALE_GRAY) for r in rarities]

    fig, ax = plt.subplots(figsize=(10, 8))

    bars = ax.barh(stats["card_name"], stats["win_rate"] * 100,
                   color=colors, edgecolor="none", height=0.65)

    # linha de 50%
    ax.axvline(50, color=ROYALE_GRAY, linewidth=1.2, linestyle="--", alpha=0.7, label="50% baseline")

    # labels de win rate nas barras
    for bar, (_, row) in zip(bars, stats.iterrows()):
        wr = row["win_rate"] * 100
        ax.text(wr + 0.2, bar.get_y() + bar.get_height() / 2,
                f"{wr:.1f}%", va="center", ha="left",
                fontsize=8.5, color=ROYALE_LIGHT, fontweight="bold")

    # legenda de raridade
    legend_items = [
        mpatches.Patch(color=c, label=r.capitalize())
        for r, c in CARD_RARITY_COLORS.items() if r != "unknown"
    ]
    ax.legend(handles=legend_items, loc="lower right", fontsize=8,
              framealpha=0.2, labelcolor=ROYALE_LIGHT)

    title = f"Top {n} Cartas por Win Rate"
    if trophy_range:
        title += f"  [{trophy_range} trofeus]"
    ax.set_title(title)
    ax.set_xlabel("Win Rate (%)")
    ax.set_xlim(45, stats["win_rate"].max() * 100 + 2)
    ax.tick_params(axis="y", labelsize=9)
    add_watermark(ax)

    fig.tight_layout()
    if save:
        fname = f"top_cards_winrate{'_' + trophy_range if trophy_range else ''}.png"
        fig.savefig(OUT_DIR / fname)
        print(f"Salvo: {fname}")
    return fig


def plot_meta_scatter(
    df: pd.DataFrame | None = None,
    min_games: int = 200,
    save: bool = True,
) -> plt.Figure:
    """
    Scatter plot: Usage Rate × Win Rate por carta.
    Quadrantes revelam o estado do meta:
      Alto uso + Alto WR  → Cartas dominantes (nerf candidates)
      Alto uso + Baixo WR → Populares mas ruins
      Baixo uso + Alto WR → Subestimadas (hidden gems)
      Baixo uso + Baixo WR → Irrelevantes
    """
    apply_theme()
    df = df if df is not None else load_battles()
    ref = load_cards_ref()

    stats = usage_vs_winrate(df, min_games=min_games)
    avg_wr = stats["win_rate"].mean() * 100
    avg_ur = stats["usage_rate"].mean() * 100

    quadrant_colors = {
        "Dominante":     ROYALE_RED,
        "Nichada":       ROYALE_GREEN,
        "Popular fraca": ROYALE_GOLD,
        "Negligenciada": ROYALE_GRAY,
    }

    fig, ax = plt.subplots(figsize=(12, 8))

    for quad, group in stats.groupby("quadrant"):
        color = quadrant_colors.get(quad, ROYALE_GRAY)
        rarities = [ref.get(str(cid), {}).get("rarity", "unknown")
                    for cid in group["card_id"]]
        sizes = [80 if r in ("legendary", "champion") else 55 for r in rarities]
        ax.scatter(
            group["usage_rate"] * 100,
            group["win_rate"] * 100,
            c=color, s=sizes, alpha=0.85,
            edgecolors="white", linewidths=0.4,
            label=quad, zorder=3,
        )

    # labels dos pontos
    for _, row in stats.iterrows():
        ax.annotate(
            row["card_name"],
            (row["usage_rate"] * 100, row["win_rate"] * 100),
            textcoords="offset points", xytext=(5, 3),
            fontsize=6.5, color=ROYALE_LIGHT, alpha=0.9,
        )

    # linhas de média
    ax.axhline(avg_wr, color=ROYALE_GRAY, linewidth=0.8, linestyle="--", alpha=0.6)
    ax.axvline(avg_ur, color=ROYALE_GRAY, linewidth=0.8, linestyle="--", alpha=0.6)

    # labels dos quadrantes
    ax_xl, ax_xr = ax.get_xlim() if ax.get_xlim() != (0, 1) else (0, stats["usage_rate"].max() * 100 + 5)
    ax.text(avg_ur * 1.02, avg_wr * 1.01, "DOMINANTE",
            color=ROYALE_RED, fontsize=8, fontweight="bold", alpha=0.6)
    ax.text(0.5, avg_wr * 1.01, "SUBESTIMADA",
            color=ROYALE_GREEN, fontsize=8, fontweight="bold", alpha=0.6)
    ax.text(avg_ur * 1.02, avg_wr * 0.99, "POPULAR MAS FRACA",
            color=ROYALE_GOLD, fontsize=8, fontweight="bold", alpha=0.6, va="top")
    ax.text(0.5, avg_wr * 0.99, "NEGLIGENCIADA",
            color=ROYALE_GRAY, fontsize=8, fontweight="bold", alpha=0.6, va="top")

    ax.set_title("Meta Atual — Usage Rate × Win Rate por Carta")
    ax.set_xlabel("Usage Rate (% de decks)")
    ax.set_ylabel("Win Rate (%)")
    ax.legend(fontsize=9, framealpha=0.2, labelcolor=ROYALE_LIGHT)
    add_watermark(ax)

    fig.tight_layout()
    if save:
        fig.savefig(OUT_DIR / "meta_scatter.png")
        print("Salvo: meta_scatter.png")
    return fig


def plot_winrate_by_trophy(
    df: pd.DataFrame | None = None,
    top_n_cards: int = 12,
    min_games: int = 100,
    save: bool = True,
) -> plt.Figure:
    """
    Heatmap: cartas (linhas) × faixa de trofeus (colunas) = win rate.
    Revela quais cartas são fortes em cada nível de progressão.
    """
    apply_theme()
    df = df if df is not None else load_battles()

    by_trophy = card_win_rate_by_trophy(df)
    by_trophy = by_trophy[by_trophy["games_played"] >= min_games]

    # seleciona as cartas mais jogadas no total
    top_card_names = (
        by_trophy.groupby("card_name")["games_played"].sum()
        .nlargest(top_n_cards).index.tolist()
    )
    filtered = by_trophy[by_trophy["card_name"].isin(top_card_names)]

    pivot = filtered.pivot_table(
        index="card_name", columns="trophy_range",
        values="win_rate", aggfunc="mean"
    ).dropna(how="all")

    fig, ax = plt.subplots(figsize=(10, 7))

    sns.heatmap(
        pivot * 100,
        ax=ax,
        cmap="RdYlGn",
        center=50,
        annot=True,
        fmt=".1f",
        annot_kws={"size": 8},
        linewidths=0.3,
        linecolor="#1A1A2E",
        cbar_kws={"label": "Win Rate (%)"},
    )

    ax.set_title("Win Rate por Carta e Faixa de Trofeus")
    ax.set_xlabel("Faixa de Trofeus")
    ax.set_ylabel("")
    ax.tick_params(axis="x", rotation=0)
    ax.tick_params(axis="y", rotation=0)
    add_watermark(ax)

    fig.tight_layout()
    if save:
        fig.savefig(OUT_DIR / "winrate_by_trophy_heatmap.png")
        print("Salvo: winrate_by_trophy_heatmap.png")
    return fig


def plot_crown_distribution(
    df: pd.DataFrame | None = None,
    save: bool = True,
) -> plt.Figure:
    """
    Barras de distribuição de coroas do vencedor — revela o estilo do meta.
    """
    apply_theme()
    df = df if df is not None else load_battles()

    crowns = df["winner_crowns"].value_counts().sort_index()
    total = crowns.sum()
    colors = [ROYALE_BLUE, ROYALE_GOLD, ROYALE_RED]
    labels = [f"{int(c)} coroa{'s' if c > 1 else ''}" for c in crowns.index]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 5))

    # barras
    bars = ax1.bar(labels, crowns.values / total * 100,
                   color=colors, edgecolor="none", width=0.5)
    for bar, val in zip(bars, crowns.values):
        ax1.text(bar.get_x() + bar.get_width() / 2,
                 bar.get_height() + 0.5,
                 f"{val/total:.1%}", ha="center", va="bottom",
                 fontsize=10, fontweight="bold", color=ROYALE_LIGHT)
    ax1.set_title("Distribuição de Coroas do Vencedor")
    ax1.set_ylabel("% das Batalhas")
    ax1.set_ylim(0, crowns.max() / total * 120)
    add_watermark(ax1)

    # pizza
    wedge_props = {"edgecolor": "#1A1A2E", "linewidth": 2}
    wedges, texts, autotexts = ax2.pie(
        crowns.values, labels=labels, colors=colors,
        autopct="%1.1f%%", startangle=90,
        wedgeprops=wedge_props, pctdistance=0.75,
    )
    for t in texts:
        t.set_color(ROYALE_LIGHT)
    for at in autotexts:
        at.set_color(ROYALE_LIGHT)
        at.set_fontsize(10)
        at.set_fontweight("bold")

    ax2.set_title("Proporção de Vitórias por Coroas")
    add_watermark(ax2)

    fig.suptitle("Como Terminam as Batalhas no Clash Royale?", y=1.02)
    fig.tight_layout()
    if save:
        fig.savefig(OUT_DIR / "crown_distribution.png")
        print("Salvo: crown_distribution.png")
    return fig


def plot_elixir_efficiency(
    df: pd.DataFrame | None = None,
    save: bool = True,
) -> plt.Figure:
    """
    Curva de win rate × elixir médio do deck.
    Revela o custo de elixir ótimo para vencer no meta atual.
    """
    apply_theme()
    from analytics.deck_stats import elixir_win_rate
    df = df if df is not None else load_battles()

    data = elixir_win_rate(df, bins=14)
    data = data[data["games"] >= 100]

    fig, ax = plt.subplots(figsize=(10, 5))

    ax.plot(data["elixir_mid"], data["win_rate"] * 100,
            color=ROYALE_GOLD, linewidth=2.5, marker="o",
            markersize=6, markerfacecolor=ROYALE_BLUE,
            markeredgecolor=ROYALE_GOLD, zorder=3)

    ax.fill_between(data["elixir_mid"], data["win_rate"] * 100, 50,
                    where=data["win_rate"] > 0.5,
                    alpha=0.15, color=ROYALE_GREEN, label="Acima de 50%")
    ax.fill_between(data["elixir_mid"], data["win_rate"] * 100, 50,
                    where=data["win_rate"] < 0.5,
                    alpha=0.15, color=ROYALE_RED, label="Abaixo de 50%")

    ax.axhline(50, color=ROYALE_GRAY, linewidth=1, linestyle="--", alpha=0.7)

    # ponto ótimo
    best = data.loc[data["win_rate"].idxmax()]
    ax.annotate(
        f"Ótimo: {best['elixir_mid']:.1f} elixir\n({best['win_rate']:.1%} WR)",
        (best["elixir_mid"], best["win_rate"] * 100),
        xytext=(best["elixir_mid"] + 0.3, best["win_rate"] * 100 - 1),
        fontsize=9, color=ROYALE_GOLD, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=ROYALE_GOLD, lw=1.2),
    )

    # tamanho de amostra como barras secundárias
    ax2 = ax.twinx()
    ax2.bar(data["elixir_mid"], data["games"], width=0.22,
            color=ROYALE_BLUE, alpha=0.25, label="Amostras")
    ax2.set_ylabel("Nº de decks", color=ROYALE_GRAY, fontsize=9)
    ax2.tick_params(axis="y", colors=ROYALE_GRAY)

    ax.set_title("Eficiência de Elixir — Custo Médio do Deck vs Win Rate")
    ax.set_xlabel("Elixir Médio do Deck")
    ax.set_ylabel("Win Rate (%)")
    ax.set_ylim(40, 60)
    ax.legend(fontsize=9, framealpha=0.2, loc="upper right")
    add_watermark(ax)

    fig.tight_layout()
    if save:
        fig.savefig(OUT_DIR / "elixir_efficiency.png")
        print("Salvo: elixir_efficiency.png")
    return fig
