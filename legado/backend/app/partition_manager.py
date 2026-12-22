"""
Gerenciamento de partições diárias da tabela battles.
Cada dia é uma partição separada: battles_YYYY_MM_DD.
Archive = DROP TABLE battles_YYYY_MM_DD — libera espaço OS instantaneamente, sem VACUUM.
"""
from __future__ import annotations

import logging
from datetime import date, timedelta

from sqlalchemy import text

log = logging.getLogger(__name__)


def _pname(d: date) -> str:
    return f"battles_{d.strftime('%Y_%m_%d')}"


def is_partitioned(engine) -> bool:
    """Retorna True se a tabela battles usa particionamento por range."""
    with engine.connect() as conn:
        row = conn.execute(text("""
            SELECT relkind FROM pg_class
            WHERE relname = 'battles'
              AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
        """)).fetchone()
    return row is not None and row[0] == 'p'


def create_partition(conn, d: date) -> bool:
    """Cria partição diária para d se não existir. Retorna True se executou o CREATE."""
    name  = _pname(d)
    start = d.isoformat()
    end   = (d + timedelta(days=1)).isoformat()
    try:
        conn.execute(text(
            f"CREATE TABLE IF NOT EXISTS {name} "
            f"PARTITION OF battles "
            f"FOR VALUES FROM ('{start}') TO ('{end}')"
        ))
        return True
    except Exception as exc:
        log.error("[Partitions] Erro ao criar %s: %s", name, exc)
        return False


def drop_partition(conn, d: date) -> bool:
    """Dropa partição do dia d. Libera espaço no OS imediatamente — sem VACUUM."""
    name = _pname(d)
    try:
        conn.execute(text(f"DROP TABLE IF EXISTS {name}"))
        log.info("[Partitions] %s removida", name)
        return True
    except Exception as exc:
        log.error("[Partitions] Erro ao dropar %s: %s", name, exc)
        return False


def ensure_partitions(conn, days_ahead: int = 30, days_back: int = 30) -> int:
    """Cria partições de days_back dias atrás até days_ahead dias no futuro."""
    today   = date.today()
    created = 0
    for i in range(-days_back, days_ahead + 1):
        if create_partition(conn, today + timedelta(days=i)):
            created += 1
    return created
