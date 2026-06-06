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

engine = (
    create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        future=True,
        connect_args={"connect_timeout": 3},  # falha rápido se DB offline
    )
    if DATABASE_URL else None
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine) if engine else None


class Base(DeclarativeBase):
    pass


def is_db_available() -> bool:
    if engine is None:
        return False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def create_tables() -> None:
    """Cria todas as tabelas se ainda não existirem."""
    if engine is None:
        raise RuntimeError("DATABASE_URL não configurado")
    from db import models  # noqa: F401 — registra os models no metadata
    Base.metadata.create_all(bind=engine)


def get_session():
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL não configurado")
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
