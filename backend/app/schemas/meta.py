"""
Contratos de resposta dos endpoints /api/meta.

Nota sobre campos opcionais: o cache tem dois construtores (SQL e pandas) que
produzem colunas ligeiramente diferentes — p.ex. `total_battles` e as colunas
wilson só existem no caminho pandas. As rotas usam `response_model_exclude_unset`,
então campos ausentes na origem somem da resposta (como hoje) em vez de virar null.
"""

from enum import Enum

from pydantic import BaseModel


class CardSortBy(str, Enum):
    """Ordenações aceitas em /api/meta/cards (substitui o regex= deprecado)."""
    win_rate = "win_rate"
    usage_rate = "usage_rate"
    games_played = "games_played"


class CardStatOut(BaseModel):
    """Estatística agregada de uma carta."""
    card_id: str
    card_name: str = ""
    games_played: int = 0
    wins: int | None = None
    total_battles: int | None = None       # só no caminho pandas
    win_rate: float | None = None          # None quando NaN (poucos jogos)
    usage_rate: float | None = None
    wilson_ci_low: float | None = None
    wilson_ci_high: float | None = None
    # Enriquecimento do cards_ref (services/cards.py) — varia por endpoint.
    rarity: str | None = None
    elixir: int | None = None
    icon_url: str | None = None


class ScatterCardOut(CardStatOut):
    """Ponto do scatter Usage × Win Rate."""
    quadrant: str | None = None


class ArenaCardOut(CardStatOut):
    """Estatística de carta segmentada por arena."""
    arena_id: int | None = None
    arena_name: str | None = None


class TrophyCardOut(CardStatOut):
    """Estatística de carta segmentada por faixa de troféus."""
    trophy_range: str | None = None


class CrownDistOut(BaseModel):
    crowns: int
    count: int
    pct: float | None = None


class ElixirBinOut(BaseModel):
    elixir_bin: str
    elixir_mid: float | None = None
    games: int
    win_rate: float | None = None


class ArenaOut(BaseModel):
    arena_id: int
    arena_name: str
    battle_count: int


class CardLevelOut(BaseModel):
    """Win rate de uma carta em um nível específico."""
    card_id: str
    card_name: str = ""
    card_level: int
    games_played: int = 0
    wins: int | None = None
    win_rate: float | None = None
    wilson_ci_low: float | None = None
    wilson_ci_high: float | None = None
    rarity: str | None = None
    icon_url: str | None = None


class DeckLevelOut(BaseModel):
    """Win rate por nível médio do deck."""
    deck_avg_level: int | float
    games: int
    wins: int | None = None
    win_rate: float | None = None
    wilson_ci_low: float | None = None
    wilson_ci_high: float | None = None


class CollectionDistOut(BaseModel):
    """Distribuição de níveis de uma carta na base de jogadores."""
    card_id: str
    card_level: int
    count: int
    pct: float | None = None
    card_name: str | None = None
    icon_url: str | None = None
    rarity: str | None = None
    elixir: int | None = None


class SummaryOut(BaseModel):
    """Resumo geral do dataset (/api/meta/summary)."""
    total_battles: int
    period_start: str | None = None
    period_end: str | None = None
    total_cards: int
    total_arenas: int
    avg_elixir_winner: float
    avg_elixir_loser: float
    levels_available: bool
    trophy_ranges: dict[str, int]


class LevelsStatusOut(BaseModel):
    available: bool
    rows: int


class LevelsCardsOut(BaseModel):
    """Envelope de /levels/cards — `available=False` quando o dataset não tem níveis."""
    available: bool
    data: list[CardLevelOut]


class DeckLevelsOut(BaseModel):
    available: bool
    data: list[DeckLevelOut]


class CollectionOut(BaseModel):
    available: bool
    data: list[CollectionDistOut]
