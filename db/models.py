"""
Modelos SQLAlchemy para batalhas, jogadores, decks ativos e cache de analytics.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    Integer,
    JSON,
    String,
    UniqueConstraint,
)

from db.database import Base


class Battle(Base):
    __tablename__ = "battles"

    id                        = Column(Integer, primary_key=True, autoincrement=True)
    battle_time               = Column(DateTime, nullable=False)
    arena_id                  = Column(Integer)
    arena_name                = Column(String(100))
    game_mode                 = Column(String(50))
    winner_tag                = Column(String(20), nullable=False)
    winner_starting_trophies  = Column(Integer)
    winner_trophy_change      = Column(Integer)
    winner_crowns             = Column(Integer)
    winner_deck               = Column(JSON)
    winner_deck_names         = Column(JSON)
    winner_elixir_avg         = Column(Float)
    winner_card_levels        = Column(JSON)
    loser_tag                 = Column(String(20))
    loser_starting_trophies   = Column(Integer)
    loser_trophy_change       = Column(Integer)   # novo
    loser_crowns              = Column(Integer)
    loser_deck                = Column(JSON)
    loser_deck_names          = Column(JSON)
    loser_elixir_avg          = Column(Float)
    loser_card_levels         = Column(JSON)

    __table_args__ = (
        UniqueConstraint("battle_time", "winner_tag", name="uq_battle_time_winner"),
    )


class Player(Base):
    __tablename__ = "players"

    id                        = Column(Integer, primary_key=True, autoincrement=True)
    collected_at              = Column(DateTime, nullable=False)
    tag                       = Column(String(20), nullable=False)
    name                      = Column(String(100))
    exp_level                 = Column(Integer)
    trophies                  = Column(Integer)
    best_trophies             = Column(Integer)
    wins                      = Column(Integer)
    losses                    = Column(Integer)
    battle_count              = Column(Integer)
    three_crown_wins          = Column(Integer)
    challenge_max_wins        = Column(Integer)
    challenge_cards_won       = Column(Integer)
    tournament_battle_count   = Column(Integer)
    war_day_wins              = Column(Integer)
    total_donations           = Column(Integer)
    star_points               = Column(Integer)
    arena_id                  = Column(Integer)
    arena_name                = Column(String(100))
    clan_tag                  = Column(String(20))
    clan_name                 = Column(String(100))
    # Path of Legends
    pol_last_league           = Column(Integer)
    pol_best_league           = Column(Integer)
    pol_best_trophies         = Column(Integer)
    # Season
    season_trophies           = Column(Integer)
    season_best               = Column(Integer)
    # Coleção de cartas
    cards_total               = Column(Integer)
    cards_maxed               = Column(Integer)
    favourite_card_id         = Column(String(20))
    favourite_card_name       = Column(String(100))
    # Deck atual
    current_deck_ids          = Column(JSON)
    current_deck_names        = Column(JSON)
    current_deck_elixir       = Column(Float)
    # Coleção completa de cartas com níveis — ouro para ML
    cards_collection          = Column(JSON)

    __table_args__ = (
        UniqueConstraint("tag", "collected_at", name="uq_player_snapshot"),
    )


class CurrentDeck(Base):
    """Meta em tempo real — deck ativo de cada jogador coletado."""
    __tablename__ = "current_decks"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    collected_at  = Column(DateTime, nullable=False)
    player_tag    = Column(String(20), nullable=False)
    trophies      = Column(Integer)
    arena_name    = Column(String(100))
    deck_ids      = Column(JSON)
    deck_names    = Column(JSON)
    deck_elixir   = Column(Float)
    pol_league    = Column(Integer)

    __table_args__ = (
        UniqueConstraint("player_tag", "collected_at", name="uq_current_deck_snapshot"),
    )


class AnalyticsCache(Base):
    """Cache de DataFrames de analytics serializado como JSON."""
    __tablename__ = "analytics_cache"

    key           = Column(String(100), primary_key=True)
    data          = Column(JSON, nullable=False)
    computed_at   = Column(DateTime, nullable=False)
    battles_count = Column(Integer, nullable=False, default=0)


class VisitedPlayer(Base):
    """Tags de jogadores já visitados pelo crawler — substitui visited_tags.txt."""
    __tablename__ = "visited_players"

    tag        = Column(String(20), primary_key=True)
    visited_at = Column(DateTime, nullable=False, default=datetime.utcnow)
