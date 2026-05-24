#!/usr/bin/env python3
"""Extrai as primeiras N linhas de battles.ndjson para data/sample/."""

from __future__ import annotations

import argparse
from pathlib import Path

ROOT = Path(__file__).parent.parent
RAW = ROOT / "data" / "raw" / "battles.ndjson"
OUT = ROOT / "data" / "sample" / "battles_sample.ndjson"


def extract(n: int = 10_000, source: Path = RAW, dest: Path = OUT) -> int:
    if not source.exists():
        raise SystemExit(f"Fonte não encontrada: {source}")

    dest.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with source.open(encoding="utf-8") as fin, dest.open("w", encoding="utf-8") as fout:
        for line in fin:
            if written >= n:
                break
            fout.write(line)
            written += 1

    print(f"Escrito {written:,} batalhas -> {dest} ({dest.stat().st_size / 1e6:.1f} MB)")
    return written


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Gera amostra NDJSON para dev/CI")
    p.add_argument("-n", type=int, default=10_000, help="Número de linhas")
    p.add_argument("--source", type=Path, default=RAW)
    p.add_argument("--out", type=Path, default=OUT)
    extract(p.parse_args().n, p.parse_args().source, p.parse_args().out)
