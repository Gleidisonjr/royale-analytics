"""Helpers de serialização JSON-safe — definição única para todo o app (Fase 1.2)."""

import math

import numpy as np


def json_safe(val):
    """Converte tipos numpy e NaN/inf para tipos Python nativos (JSON-safe)."""
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if isinstance(val, (np.bool_,)):
        return bool(val)
    if isinstance(val, (np.integer,)):
        return int(val)
    if isinstance(val, (np.floating,)):
        return None if math.isnan(val) or math.isinf(val) else float(val)
    return val


def row_to_dict(row) -> dict:
    """Converte uma linha de DataFrame em dict JSON-safe."""
    return {k: json_safe(v) for k, v in row.items()}
