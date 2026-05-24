"""
Validação e auditoria do dataset de batalhas.
Executa como script: python -m analytics.data_quality
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

from analytics.data_loader import load_battles, load_cards_ref

EXPECTED_CARDS_PER_DECK = 8


def _section(title: str) -> None:
    print(f"\n{'=' * 55}")
    print(f"  {title}")
    print("=" * 55)


def check_duplicates(df: pd.DataFrame) -> pd.DataFrame:
    key = df["winner_tag"] + "|" + df["battle_time"].astype(str)
    dupes = key.duplicated(keep=False)
    _section("DUPLICATAS")
    print(f"  Batalhas duplicadas: {dupes.sum():,}  ({dupes.sum()/len(df):.2%} do total)")
    return df[~key.duplicated(keep="first")].reset_index(drop=True)


def check_deck_integrity(df: pd.DataFrame) -> None:
    _section("INTEGRIDADE DOS DECKS")

    bad_winner = df["winner_deck"].apply(len) != EXPECTED_CARDS_PER_DECK
    bad_loser  = df["loser_deck"].apply(len)  != EXPECTED_CARDS_PER_DECK

    print(f"  Decks vencedores incompletos: {bad_winner.sum():,}")
    print(f"  Decks perdedores incompletos: {bad_loser.sum():,}")

    # verifica se alguma carta aparece mais de uma vez no mesmo deck
    dup_winner = df["winner_deck"].apply(lambda d: len(d) != len(set(d))).sum()
    dup_loser  = df["loser_deck"].apply(lambda d: len(d) != len(set(d))).sum()
    print(f"  Decks com cartas repetidas (winner): {dup_winner:,}")
    print(f"  Decks com cartas repetidas (loser):  {dup_loser:,}")


def check_card_ids(df: pd.DataFrame) -> None:
    _section("IDs DE CARTAS")
    ref = load_cards_ref()
    known_ids = set(ref.keys())

    all_ids: set[str] = set()
    for deck in pd.concat([df["winner_deck"], df["loser_deck"]]):
        all_ids.update(deck)

    unknown = all_ids - known_ids
    print(f"  IDs únicos no dataset : {len(all_ids)}")
    print(f"  IDs no catálogo API   : {len(known_ids)}")
    print(f"  IDs desconhecidos     : {len(unknown)}")
    if unknown:
        print(f"  Exemplos: {list(unknown)[:5]}")


def check_trophies(df: pd.DataFrame) -> None:
    _section("DISTRIBUIÇÃO DE TROFEUS")
    for col in ["winner_starting_trophies", "loser_starting_trophies"]:
        s = df[col]
        print(f"  {col}:")
        print(f"    min={s.min():,}  max={s.max():,}  mean={s.mean():.0f}  zeros={( s==0).sum():,}")


def check_nulls(df: pd.DataFrame) -> None:
    _section("VALORES NULOS")
    nulls = df.isnull().sum()
    nulls = nulls[nulls > 0]
    if nulls.empty:
        print("  Nenhum valor nulo encontrado.")
    else:
        for col, cnt in nulls.items():
            print(f"  {col}: {cnt:,} nulos ({cnt/len(df):.2%})")


def check_crowns(df: pd.DataFrame) -> None:
    _section("VALIDADE DAS COROAS")
    invalid = df[df["winner_crowns"] <= df["loser_crowns"]]
    print(f"  Batalhas onde winner_crowns <= loser_crowns: {len(invalid):,}")
    print(f"  (deveria ser 0 — empates foram filtrados no crawler)")

    dist = df["winner_crowns"].value_counts().sort_index()
    print(f"  Distribuição de coroas do vencedor:")
    for crowns, cnt in dist.items():
        bar = "█" * int(cnt / len(df) * 40)
        print(f"    {crowns} coroas: {cnt:>7,}  {cnt/len(df):.1%}  {bar}")


def check_time_coverage(df: pd.DataFrame) -> None:
    _section("COBERTURA TEMPORAL")
    weekly = df.groupby(df["battle_time"].dt.to_period("W")).size()
    print(f"  Semanas cobertas: {len(weekly)}")
    for week, cnt in weekly.items():
        bar = "█" * min(int(cnt / 1000), 40)
        print(f"  {week}  {cnt:>7,}  {bar}")


def check_arenas(df: pd.DataFrame) -> None:
    _section("COBERTURA DE ARENAS")
    arena_dist = (
        df.groupby(["arena_id", "arena_name"])
        .size()
        .reset_index(name="count")
        .sort_values("count", ascending=False)
    )
    total = len(df)
    for _, r in arena_dist.iterrows():
        pct = r["count"] / total
        bar = "█" * int(pct * 30)
        print(f"  {r['arena_name']:<25}  {r['count']:>7,}  ({pct:.1%})  {bar}")


def run_full_audit(df: pd.DataFrame | None = None) -> pd.DataFrame:
    sys.stdout.reconfigure(encoding="utf-8")
    df = df if df is not None else load_battles()
    print(f"\nAuditando {len(df):,} batalhas...")

    df = check_duplicates(df)
    check_nulls(df)
    check_deck_integrity(df)
    check_card_ids(df)
    check_crowns(df)
    check_trophies(df)
    check_arenas(df)
    check_time_coverage(df)

    print(f"\n{'=' * 55}")
    print(f"  Auditoria concluída. Dataset limpo: {len(df):,} batalhas.")
    print("=" * 55)
    return df


if __name__ == "__main__":
    run_full_audit()
