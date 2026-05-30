import math


def _safe(val):
    """Converte NaN/inf para None (JSON-safe)."""
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    return val


def _row_to_dict(row) -> dict:
    return {k: _safe(v) for k, v in row.items()}
