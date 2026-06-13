import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { matchupApi, type MatchupCard } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";

const TROPHY_RANGES = ["<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"];

function wrColor(wr: number | null): string {
  if (wr === null) return "var(--border)";
  const t = Math.max(0, Math.min(1, (wr - 0.40) / 0.20));
  if (t < 0.5) {
    const s = t * 2;
    const r = Math.round(254 * (1 - s) + 241 * s);
    const g = Math.round(202 * (1 - s) + 245 * s);
    const b = Math.round(202 * (1 - s) + 249 * s);
    return `rgb(${r},${g},${b})`;
  }
  const s = (t - 0.5) * 2;
  const r = Math.round(241 * (1 - s) + 167 * s);
  const g = Math.round(245 * (1 - s) + 243 * s);
  const b = Math.round(249 * (1 - s) + 208 * s);
  return `rgb(${r},${g},${b})`;
}

interface CardPickerProps {
  label: string;
  selected: MatchupCard[];
  allCards: MatchupCard[];
  onChange: (cards: MatchupCard[]) => void;
}

function CardPicker({ label, selected, allCards, onChange }: CardPickerProps) {
  const [search, setSearch]   = useState("");
  const [open, setOpen]       = useState(false);
  const containerRef          = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectedIds = useMemo(() => new Set(selected.map(c => c.id)), [selected]);

  const suggestions = useMemo(
    () =>
      allCards
        .filter(c => !selectedIds.has(c.id) && c.name.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 24),
    [allCards, selectedIds, search],
  );

  function add(card: MatchupCard) {
    if (selected.length < 8 && !selectedIds.has(card.id)) {
      onChange([...selected, card]);
      setSearch("");
    }
  }

  function remove(id: string) {
    onChange(selected.filter(c => c.id !== id));
  }

  return (
    <div
      className="rounded-xl p-4 space-y-3"
      style={{ background: "#fff", border: "1px solid var(--border)" }}
    >
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>
          {label}
        </h3>
        <span className="text-[11px] tabular-nums" style={{ color: "var(--text-3)" }}>
          {selected.length}/8
        </span>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map(c => (
            <button
              key={c.id}
              onClick={() => remove(c.id)}
              title={`Remover ${c.name}`}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors"
              style={{
                background: "var(--blue-light)",
                border: "1px solid #bfdbfe",
                color: "var(--blue)",
              }}
            >
              {c.icon_url && (
                <img src={c.icon_url} alt="" className="w-4 h-4 object-contain" />
              )}
              {c.name}
              <span style={{ opacity: 0.6, marginLeft: 1 }}>×</span>
            </button>
          ))}
        </div>
      )}

      {selected.length < 8 ? (
        <div ref={containerRef} className="relative">
          <input
            type="text"
            placeholder="Buscar carta..."
            value={search}
            onChange={e => { setSearch(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            className="w-full px-3 py-2 rounded-lg text-[13px] outline-none"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              color: "var(--text-1)",
            }}
          />
          {open && suggestions.length > 0 && (
            <div
              className="absolute left-0 right-0 z-20 rounded-xl mt-1 overflow-y-auto"
              style={{
                background: "#fff",
                border: "1px solid var(--border)",
                maxHeight: 240,
                boxShadow: "0 8px 24px rgba(0,0,0,0.10)",
              }}
            >
              {suggestions.map(c => (
                <button
                  key={c.id}
                  onMouseDown={e => { e.preventDefault(); add(c); setOpen(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left transition-colors"
                  style={{ color: "var(--text-1)" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >
                  {c.icon_url && (
                    <img src={c.icon_url} alt="" className="w-5 h-5 object-contain flex-shrink-0" />
                  )}
                  <span className="text-[12px]">{c.name}</span>
                  {c.elixir > 0 && (
                    <span className="ml-auto text-[11px]" style={{ color: "#8b5cf6" }}>
                      {c.elixir}💧
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-[12px]" style={{ color: "var(--text-3)" }}>
          Deck completo — clique em uma carta para remover
        </p>
      )}

      {selected.length === 0 && (
        <p className="text-[12px]" style={{ color: "var(--text-3)" }}>
          Adicione até 8 cartas buscando pelo nome acima
        </p>
      )}
    </div>
  );
}

export function MatchupPage() {
  const [myCards, setMyCards]       = useState<MatchupCard[]>([]);
  const [oppCards, setOppCards]     = useState<MatchupCard[]>([]);
  const [trophyRange, setTrophyRange] = useState<string | null>(null);

  const { data: cardsData } = useQuery({
    queryKey: ["matchup-cards"],
    queryFn:  matchupApi.cards,
    staleTime: Infinity,
  });

  const allCards = cardsData?.cards ?? [];

  const myIds  = myCards.map(c => c.id);
  const oppIds = oppCards.map(c => c.id);
  const hasDecks = myCards.length > 0 && oppCards.length > 0;

  const { data: compareData, isFetching } = useQuery({
    queryKey: ["matchup-compare", myIds, oppIds, trophyRange],
    queryFn:  () => matchupApi.compare(myIds, oppIds, trophyRange ? { trophy_range: trophyRange } : undefined),
    enabled:  hasDecks,
    staleTime: 60_000,
  });

  const pairLookup = useMemo(() => {
    const map = new Map<string, { wr: number | null; enc: number }>();
    for (const p of compareData?.pairs ?? []) {
      map.set(`${p.my_card}|${p.opp_card}`, { wr: p.win_rate, enc: p.encounters });
    }
    return map;
  }, [compareData]);

  const expectedWr = compareData?.expected_wr;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Análise de Matchup"
        description="Monte dois decks e veja o win rate esperado de cada confronto carta a carta."
      />

      {/* Filtro de troféus */}
      <div className="card py-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-[11px] uppercase tracking-widest font-semibold"
            style={{ color: "var(--text-3)" }}
          >
            Faixa de Troféus
          </span>
          {([null, ...TROPHY_RANGES] as (string | null)[]).map(r => (
            <button
              key={r ?? "all"}
              onClick={() => setTrophyRange(r)}
              className="px-3 py-1 rounded text-[12px] font-medium transition-all"
              style={
                trophyRange === r
                  ? { background: "var(--blue)", color: "#fff" }
                  : {
                      background: "var(--surface-2)",
                      color: "var(--text-2)",
                      border: "1px solid var(--border)",
                    }
              }
            >
              {r ?? "Todos"}
            </button>
          ))}
        </div>
      </div>

      {/* Seletores de deck */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CardPicker
          label="Meu Deck"
          selected={myCards}
          allCards={allCards}
          onChange={setMyCards}
        />
        <CardPicker
          label="Deck do Adversário"
          selected={oppCards}
          allCards={allCards}
          onChange={setOppCards}
        />
      </div>

      {/* Resultados */}
      {hasDecks && (
        <div className="space-y-4">
          {/* Badge de winrate esperado */}
          <div className="card flex items-center justify-between flex-wrap gap-3 py-3">
            <div className="flex items-center gap-3">
              <span
                className="text-[11px] uppercase tracking-widest font-semibold"
                style={{ color: "var(--text-3)" }}
              >
                Winrate Esperado
              </span>
              {isFetching ? (
                <div
                  className="w-5 h-5 border-2 border-t-transparent rounded-full animate-spin"
                  style={{ borderColor: "var(--blue)", borderTopColor: "transparent" }}
                />
              ) : expectedWr != null ? (
                <span
                  className="text-[24px] font-bold tabular-nums"
                  style={{ color: expectedWr >= 0.5 ? "var(--wr-vhigh)" : "var(--wr-vlow)" }}
                >
                  {(expectedWr * 100).toFixed(1)}%
                  <span className="text-[14px] ml-1">
                    {expectedWr >= 0.5 ? "▲" : "▼"}
                  </span>
                </span>
              ) : (
                <span className="text-[14px]" style={{ color: "var(--text-3)" }}>
                  Sem dados suficientes
                </span>
              )}
            </div>
            {compareData && compareData.total_encounters > 0 && (
              <span className="text-[12px]" style={{ color: "var(--text-3)" }}>
                {compareData.total_encounters.toLocaleString()} batalhas
              </span>
            )}
          </div>

          {/* Tabela de confrontos */}
          <div
            className="rounded-xl overflow-hidden"
            style={{ background: "#fff", border: "1px solid var(--border)" }}
          >
            <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
              <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
                Linhas: Meu Deck &nbsp;·&nbsp; Colunas: Deck Adversário
                &nbsp;·&nbsp; Valores: win rate da minha carta contra a carta da coluna
              </p>
            </div>

            <div className="overflow-x-auto p-4">
              <table style={{ borderCollapse: "separate", borderSpacing: 3 }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: 130 }} />
                    {oppCards.map(c => (
                      <th
                        key={c.id}
                        className="pb-2"
                        style={{ width: 64, fontWeight: 500, color: "var(--text-2)" }}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          {c.icon_url && (
                            <img src={c.icon_url} alt="" className="w-7 h-7 object-contain" />
                          )}
                          <span
                            className="text-[9px] text-center leading-tight"
                            style={{ maxWidth: 56, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", display: "block" }}
                          >
                            {c.name}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {myCards.map(myCard => (
                    <tr key={myCard.id}>
                      <td className="pr-3 pb-0.5">
                        <div className="flex items-center gap-1.5">
                          {myCard.icon_url && (
                            <img src={myCard.icon_url} alt="" className="w-5 h-5 object-contain flex-shrink-0" />
                          )}
                          <span
                            className="text-[11px] truncate"
                            style={{ color: "var(--text-1)", maxWidth: 100 }}
                          >
                            {myCard.name}
                          </span>
                        </div>
                      </td>
                      {oppCards.map(oppCard => {
                        const pair =
                          myCard.id !== oppCard.id
                            ? pairLookup.get(`${myCard.id}|${oppCard.id}`)
                            : null;
                        const wr  = pair?.wr ?? null;
                        const enc = pair?.enc ?? 0;
                        return (
                          <td key={oppCard.id}>
                            <div
                              title={
                                myCard.id === oppCard.id
                                  ? "Mesma carta"
                                  : wr != null
                                  ? `${(wr * 100).toFixed(1)}% — ${enc.toLocaleString()} batalhas`
                                  : "Sem dados suficientes"
                              }
                              style={{
                                width: 60,
                                height: 36,
                                background: myCard.id === oppCard.id ? "var(--surface-2)" : wrColor(wr),
                                borderRadius: 4,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 600,
                                color: "var(--text-1)",
                                fontSize: 11,
                                opacity: isFetching ? 0.5 : 1,
                                transition: "opacity .15s",
                              }}
                            >
                              {myCard.id !== oppCard.id && wr != null
                                ? `${(wr * 100).toFixed(0)}%`
                                : ""}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!hasDecks && (
        <div
          className="card flex flex-col items-center gap-2 py-14"
          style={{ color: "var(--text-3)" }}
        >
          <p className="text-[15px] font-medium" style={{ color: "var(--text-2)" }}>
            Selecione cartas nos dois decks para ver os matchups
          </p>
          <p className="text-[12px]">
            Comece buscando uma carta no campo "Meu Deck"
          </p>
        </div>
      )}

      {/* Legenda */}
      <div className="card flex items-center gap-4 flex-wrap py-3">
        <span
          className="text-[11px] uppercase tracking-widest font-semibold"
          style={{ color: "var(--text-3)" }}
        >
          Legenda
        </span>
        {([
          { wr: 0.57, label: "Vantagem" },
          { wr: 0.50, label: "Neutro" },
          { wr: 0.43, label: "Desvantagem" },
        ] as const).map(({ wr, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ background: wrColor(wr) }} />
            <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
              {label}
            </span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-sm" style={{ background: "var(--border)" }} />
          <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
            Sem dados
          </span>
        </div>
      </div>
    </div>
  );
}
