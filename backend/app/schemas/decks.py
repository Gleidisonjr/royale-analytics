"""Contratos de resposta dos endpoints /api/decks."""

from pydantic import BaseModel


class DeckCardOut(BaseModel):
    """Carta na composição de um deck (payload de exibição)."""
    id: str
    name: str
    elixir: int = 0
    rarity: str = ""
    icon_url: str = ""


class TopDeckOut(BaseModel):
    """Deck agregado com win rate (/api/decks/top)."""
    deck_key: str
    deck_names: str
    deck_cards: list[DeckCardOut]
    games: int
    wins: int
    win_rate: float | None = None
    avg_elixir: float


class SynergyPairOut(BaseModel):
    """Par de cartas com win rate conjunto e lift (/api/decks/synergies)."""
    card_a_id: str
    card_a_name: str
    card_a_icon: str = ""
    card_b_id: str
    card_b_name: str
    card_b_icon: str = ""
    games: int
    win_rate: float | None = None
    lift: float | None = None
