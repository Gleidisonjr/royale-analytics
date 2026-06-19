import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { metaApi, CardStat } from "../lib/api";
import { EmptyState } from "../components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";

const TIERS = [
  { id: "S", color: "#f59e0b", bg: "#fffbeb", border: "#fde68a", min: 0.55 },
  { id: "A", color: "#22c55e", bg: "#f0fdf4", border: "#86efac", min: 0.52 },
  { id: "B", color: "#3b82f6", bg: "#eff6ff", border: "#93c5fd", min: 0.49 },
  { id: "C", color: "#94a3b8", bg: "var(--surface-2)", border: "var(--border)", min: 0.46 },
  { id: "D", color: "#ef4444", bg: "#fff1f2", border: "#fecaca", min: 0 },
] as const;

type TierId = typeof TIERS[number]["id"];

function classify(wr: number): TierId {
  if (wr >= 0.55) return "S";
  if (wr >= 0.52) return "A";
  if (wr >= 0.49) return "B";
  if (wr >= 0.46) return "C";
  return "D";
}

export function TierListPage() {
  const [minGames, setMinGames] = useState(100);
  const [selectedArena, setSelectedArena] = useState<string>("");

  const { data: arenas } = useQuery({
    queryKey: ["meta-arenas"],
    queryFn: metaApi.arenas,
    staleTime: 30 * 60 * 1000,
  });

  const { data: cards, isLoading, error } = useQuery({
    queryKey: ["meta-cards-tier", minGames, selectedArena],
    queryFn: () =>
      selectedArena
        ? metaApi.cardsByArena(selectedArena)
        : metaApi.cards({ min_games: minGames, sort_by: "win_rate", limit: 121 }),
    staleTime: 5 * 60 * 1000,
  });

  const tiered = useMemo((): Record<TierId, CardStat[]> => {
    const result: Record<TierId, CardStat[]> = { S: [], A: [], B: [], C: [], D: [] };
    if (!cards) return result;
    for (const card of cards) result[classify(card.win_rate)].push(card);
    return result;
  }, [cards]);

  if (isLoading) return (
    <div className="p-4 md:p-6 space-y-3 max-w-5xl mx-auto">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-20 rounded-xl w-full" />
      ))}
    </div>
  );

  if (error || !cards) return (
    <EmptyState title="Erro ao carregar" description="Não foi possível buscar as cartas." />
  );

  if (cards.length === 0) return (
    <EmptyState
      title="Sem dados suficientes"
      description="Ainda sem batalhas suficientes para calcular o tier list. Reduza o filtro de partidas mínimas."
    />
  );

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold" style={{ color: "var(--text-1)" }}>Tier List</h1>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-2)" }}>
            {cards.length} cartas{selectedArena ? ` em ${selectedArena}` : ` com ≥${minGames.toLocaleString("pt-BR")} partidas`} — classificadas por win rate
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Arena filter */}
          {arenas && arenas.length > 0 && (
            <>
              <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Arena</span>
              <select
                className="text-[12px] px-2 py-1.5 rounded-lg border"
                style={{ background: "var(--surface-2)", color: "var(--text-1)", borderColor: "var(--border)" }}
                value={selectedArena}
                onChange={e => setSelectedArena(e.target.value)}
              >
                <option value="">Todas</option>
                {arenas.map(a => (
                  <option key={a.arena_id} value={a.arena_name}>{a.arena_name}</option>
                ))}
              </select>
            </>
          )}

          {/* Min games (hidden when arena selected) */}
          {!selectedArena && (
            <>
              <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Mín. partidas</span>
              <select
                className="text-[12px] px-2 py-1.5 rounded-lg border"
                style={{ background: "var(--surface-2)", color: "var(--text-1)", borderColor: "var(--border)" }}
                value={minGames}
                onChange={e => setMinGames(Number(e.target.value))}
              >
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={500}>500</option>
                <option value={1000}>1.000</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Tier rows */}
      <div className="space-y-2">
        {TIERS.map(tier => {
          const tierCards = tiered[tier.id];
          return (
            <div
              key={tier.id}
              className="flex gap-3 rounded-xl p-3 items-start"
              style={{ background: tier.bg, border: `1px solid ${tier.border}` }}
            >
              {/* Tier label */}
              <div
                className="flex items-center justify-center w-12 h-12 rounded-xl flex-shrink-0 font-black text-2xl"
                style={{ background: tier.color, color: "#fff" }}
              >
                {tier.id}
              </div>

              {/* Cards */}
              {tierCards.length === 0 ? (
                <div className="flex items-center h-12 text-[12px]" style={{ color: "var(--text-2)" }}>
                  Nenhuma carta neste tier
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {tierCards.map(card => (
                    <div key={card.card_id} className="group relative flex flex-col items-center gap-0.5">
                      {card.icon_url
                        ? <img
                            src={card.icon_url}
                            alt={card.card_name}
                            className="w-12 h-12 object-contain rounded-lg"
                            style={{ border: `2px solid ${tier.border}` }}
                          />
                        : <div
                            className="w-12 h-12 rounded-lg"
                            style={{ background: "var(--surface-3)", border: `2px solid ${tier.border}` }}
                          />
                      }
                      <span className="text-[10px] font-semibold" style={{ color: tier.color }}>
                        {(card.win_rate * 100).toFixed(1)}%
                      </span>

                      {/* Tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        <div
                          className="rounded-xl px-3 py-2 text-[11px] shadow-lg space-y-0.5"
                          style={{ background: "var(--surface-1)", border: "1px solid var(--border)", color: "var(--text-1)" }}
                        >
                          <div className="font-semibold text-[12px]">{card.card_name}</div>
                          <div style={{ color: "var(--text-2)" }}>
                            Win rate: <strong style={{ color: "var(--text-1)" }}>{(card.win_rate * 100).toFixed(2)}%</strong>
                          </div>
                          <div style={{ color: "var(--text-2)" }}>
                            Uso: <strong style={{ color: "var(--text-1)" }}>{(card.usage_rate * 100).toFixed(2)}%</strong>
                          </div>
                          <div style={{ color: "var(--text-2)" }}>
                            Partidas: <strong style={{ color: "var(--text-1)" }}>{card.games_played.toLocaleString("pt-BR")}</strong>
                          </div>
                          <div style={{ color: "var(--text-2)" }}>
                            Elixir: <strong style={{ color: "var(--text-1)" }}>{card.elixir}</strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <p className="text-[11px] text-center pt-1" style={{ color: "var(--text-2)" }}>
        S ≥ 55% · A 52–55% · B 49–52% · C 46–49% · D &lt; 46%
        {selectedArena && <> · filtrando por <strong>{selectedArena}</strong></>}
      </p>
    </div>
  );
}
