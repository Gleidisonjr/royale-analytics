import math

import numpy as np


def _safe(val):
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


def _row_to_dict(row) -> dict:
    return {k: _safe(v) for k, v in row.items()}
