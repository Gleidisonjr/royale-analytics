"""Contratos de resposta dos endpoints /api/live (meta em tempo real)."""

from pydantic import BaseModel


class LiveStatsOut(BaseModel):
    """
    Resumo dos snapshots coletados (/api/live/stats).
    Sem dados, o payload histórico tem só total_snapshots + hours_window —
    a rota usa `response_model_exclude_unset` para manter esse formato.
    """
    total_snapshots: int
    hours_window: int
    avg_trophies: float | None = None
    max_trophies: int | None = None
    avg_elixir: float | None = None
    pol_league_distribution: dict[str, int] | None = None


class LiveDeckCardOut(BaseModel):
    """Carta de um deck do meta live — nome vem do snapshot, resto do cards_ref."""
    id: str
    name: str = ""
    icon_url: str = ""
    elixir: int = 0
    rarity: str = ""


class LiveDeckOut(BaseModel):
    """Deck agrupado por composição (/api/live/top-decks)."""
    deck_ids: list[int | str]      # preserva o tipo armazenado em current_decks
    deck_names: list[str]
    deck_cards: list[LiveDeckCardOut]
    deck_elixir: float | None = None
    usage_count: int
    usage_pct: float
    avg_trophies: float
    avg_pol_league: float
    avg_pol_league_name: str = ""


class LiveCardOut(BaseModel):
    """Carta mais usada no meta live (/api/live/top-cards)."""
    card_id: str
    card_name: str = ""
    usage_count: int
    usage_pct: float
    rarity: str = ""
    elixir: int = 0
    icon_url: str = ""
