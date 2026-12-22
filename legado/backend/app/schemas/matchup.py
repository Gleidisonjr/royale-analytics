"""Contratos de resposta dos endpoints /api/matchup."""

from pydantic import BaseModel


class MatchupStatusOut(BaseModel):
    ready: bool


class MatrixCardOut(BaseModel):
    """Carta no eixo da matriz — sem rarity, o payload da matriz nunca teve."""
    id: str
    name: str
    icon_url: str = ""
    elixir: int = 0


class MatrixOut(BaseModel):
    """Matriz NxN de win rates (/api/matchup/matrix)."""
    ready: bool
    cards: list[MatrixCardOut]
    matrix: list[list[float | None]]
    encounters: list[list[int]]


class BuilderCardOut(BaseModel):
    """Carta do deck builder (/api/matchup/cards) — inclui variantes evo/hero."""
    id: str
    name: str
    icon_url: str = ""
    elixir: int = 0
    rarity: str = "common"
    max_level: int = 14
    is_evolution: bool = False
    is_heroic: bool = False
    base_id: int | str | None = None  # preserva o tipo vindo do cards_ref


class AllCardsOut(BaseModel):
    cards: list[BuilderCardOut]


class PairOut(BaseModel):
    """Win rate de um par (minha carta × carta do oponente)."""
    my_card: str
    opp_card: str
    win_rate: float | None = None  # None = sem dados para o par
    encounters: int = 0


class CompareFilterOut(BaseModel):
    trophy_range: str | None = None
    arena_id: int | None = None


class CompareOut(BaseModel):
    """Comparação pairwise entre dois decks (/api/matchup/compare)."""
    pairs: list[PairOut]
    expected_wr: float | None = None
    total_encounters: int
    filter: CompareFilterOut


class CounterCardOut(BaseModel):
    """Carta counter/vítima com win rate do confronto."""
    id: str
    name: str
    icon_url: str = ""
    win_rate: float | None = None
    encounters: int = 0


class CountersOut(BaseModel):
    """Counters e vítimas de uma carta (/api/matchup/counters/{card_id})."""
    card_id: str
    card_name: str
    beaten_by: list[CounterCardOut]
    beats: list[CounterCardOut]
