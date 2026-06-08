"""
Engine, sessão e base declarativa para o PostgreSQL do projeto.
Lê DATABASE_URL do ambiente — se ausente, DB fica desabilitado e o
data_loader faz fallback para NDJSON.
"""

from __future__ import annotations

import os
from pathlib import Path
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=True)
except ImportError:
    pass

DATABASE_URL: str = os.getenv("DATABASE_URL", "")
# Railway/Heroku fornecem postgres:// mas SQLAlchemy 2.0 exige postgresql://
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

engine = (
    create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        future=True,
        connect_args={"connect_timeout": 10},
    )
    if DATABASE_URL else None
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine) if engine else None


class Base(DeclarativeBase):
    pass


def is_db_available() -> bool:
    if engine is None:
        import logging
        logging.getLogger(__name__).error("DATABASE_URL não configurada ou vazia.")
        return False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception as e:
        import logging
        logging.getLogger(__name__).error("Falha ao conectar no banco: %s", e)
        return False


def create_tables() -> None:
    """Cria todas as tabelas e índices se ainda não existirem."""
    if engine is None:
        raise RuntimeError("DATABASE_URL não configurado")
    from db import models  # noqa: F401 — registra os models no metadata
    Base.metadata.create_all(bind=engine)
    _create_indexes()


def _create_indexes() -> None:
    indexes = [
        "CREATE INDEX IF NOT EXISTS idx_battles_time           ON battles(battle_time DESC)",
        "CREATE INDEX IF NOT EXISTS idx_battles_winner         ON battles(winner_tag)",
        "CREATE INDEX IF NOT EXISTS idx_battles_loser          ON battles(loser_tag)",
        "CREATE INDEX IF NOT EXISTS idx_battles_winner_trophies ON battles(winner_starting_trophies)",
        "CREATE INDEX IF NOT EXISTS idx_battles_loser_trophies  ON battles(loser_starting_trophies)",
        "CREATE INDEX IF NOT EXISTS idx_players_tag            ON players(tag)",
        "CREATE INDEX IF NOT EXISTS idx_players_at             ON players(collected_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_players_trophies       ON players(trophies DESC)",
        "CREATE INDEX IF NOT EXISTS idx_players_pol            ON players(pol_last_league)",
        "CREATE INDEX IF NOT EXISTS idx_decks_at               ON current_decks(collected_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_decks_player           ON current_decks(player_tag)",
        "CREATE INDEX IF NOT EXISTS idx_decks_pol              ON current_decks(pol_league)",
        "CREATE INDEX IF NOT EXISTS idx_decks_trophies         ON current_decks(trophies DESC)",
        "CREATE INDEX IF NOT EXISTS idx_visited_at             ON visited_players(visited_at DESC)",
    ]
    with engine.begin() as conn:
        for stmt in indexes:
            try:
                conn.execute(text(stmt))
            except Exception:
                pass


def migrate_schema() -> None:
    """Adiciona colunas novas a tabelas existentes (idempotente via IF NOT EXISTS)."""
    if engine is None:
        return
    new_columns = [
        # battles
        "ALTER TABLE battles ADD COLUMN IF NOT EXISTS loser_trophy_change INTEGER",
        # players — colunas expandidas
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS best_trophies INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS three_crown_wins INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS challenge_max_wins INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS challenge_cards_won INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS tournament_battle_count INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS war_day_wins INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS total_donations INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS star_points INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS pol_last_league INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS pol_best_league INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS pol_best_trophies INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS season_trophies INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS season_best INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS cards_total INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS cards_maxed INTEGER",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS favourite_card_id VARCHAR(20)",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS favourite_card_name VARCHAR(100)",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS current_deck_elixir FLOAT",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS cards_collection JSON",
    ]
    with engine.begin() as conn:
        for stmt in new_columns:
            try:
                conn.execute(text(stmt))
            except Exception:
                pass  # coluna já existe ou erro ignorável


def get_session():
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL não configurado")
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
