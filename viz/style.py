"""Tema visual consistente para todos os gráficos do Royale Analytics."""

import matplotlib.pyplot as plt
import matplotlib as mpl

ROYALE_BLUE   = "#0A2463"
ROYALE_GOLD   = "#F5A623"
ROYALE_RED    = "#C0392B"
ROYALE_GREEN  = "#27AE60"
ROYALE_GRAY   = "#95A5A6"
ROYALE_DARK   = "#1A1A2E"
ROYALE_LIGHT  = "#F0F4F8"

PALETTE = [ROYALE_BLUE, ROYALE_GOLD, ROYALE_RED, ROYALE_GREEN,
           "#8E44AD", "#16A085", "#E67E22", "#2980B9"]

CARD_RARITY_COLORS = {
    "common":    "#95A5A6",
    "rare":      "#F39C12",
    "epic":      "#8E44AD",
    "legendary": "#F5A623",
    "champion":  "#E74C3C",
    "unknown":   "#BDC3C7",
}


def apply_theme():
    """Aplica o tema Royale Analytics globalmente."""
    mpl.rcParams.update({
        "figure.facecolor":   ROYALE_DARK,
        "axes.facecolor":     "#16213E",
        "axes.edgecolor":     "#2C3E50",
        "axes.labelcolor":    ROYALE_LIGHT,
        "axes.titlecolor":    ROYALE_GOLD,
        "axes.titlesize":     14,
        "axes.titleweight":   "bold",
        "axes.titlepad":      12,
        "axes.grid":          True,
        "axes.axisbelow":     True,
        "grid.color":         "#2C3E50",
        "grid.linewidth":     0.6,
        "text.color":         ROYALE_LIGHT,
        "xtick.color":        ROYALE_LIGHT,
        "ytick.color":        ROYALE_LIGHT,
        "xtick.labelsize":    9,
        "ytick.labelsize":    9,
        "figure.titlesize":   16,
        "figure.titleweight": "bold",
        "font.family":        "DejaVu Sans",
        "savefig.facecolor":  ROYALE_DARK,
        "savefig.dpi":        150,
        "savefig.bbox":       "tight",
    })


def add_watermark(ax, text="Royale Analytics"):
    ax.text(
        0.99, 0.01, text,
        transform=ax.transAxes,
        fontsize=7, color=ROYALE_GRAY,
        alpha=0.5, ha="right", va="bottom",
    )
