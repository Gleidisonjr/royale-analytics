import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Shield, Swords, ExternalLink } from "lucide-react";
import { matchupApi, MatchupCard } from "../lib/api";
import { EmptyState } from "../components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";

function WinRateBar({ rate }: { rate: number }) {
  const pct = (rate * 100).toFixed(1);
  const color = rate >= 0.55 ? "var(--green)" : rate >= 0.50 ? "var(--gold)" : "var(--wr-vlow)";
  return (
    <div className="flex items-center gap-2 flex-1">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(rate * 100, 100)}%`, background: color }} />
      </div>
      <span className="text-[12px] font-bold tabular-nums w-12 text-right" style={{ color }}>{pct}%</span>
    </div>
  );
}

function CounterRow({ card, label }: { card: { id: string; name: string; icon_url: string; win_rate: number; encounters: number }; label: string }) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-2.5 transition-colors"
      style={{ borderBottom: "1px solid var(--border)" }}
      onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
    >
      {card.icon_url
        ? <img src={card.icon_url} alt={card.name} className="w-9 h-9 object-contain rounded-lg flex-shrink-0" />
        : <div className="w-9 h-9 rounded-lg flex-shrink-0" style={{ background: "var(--surface-3)" }} />
      }
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold truncate" style={{ color: "var(--text-1)" }}>{card.name}</p>
        <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
          {label} &mdash; {card.encounters.toLocaleString("pt-BR")} confrontos
        </p>
      </div>
      <WinRateBar rate={card.win_rate} />
    </div>
  );
}

export function CardCountersPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const { data: cardsData } = useQuery({
    queryKey: ["matchup-cards"],
    queryFn: matchupApi.cards,
    staleTime: 10 * 60 * 1000,
  });

  const { data: counters, isLoading, isFetching } = useQuery({
    queryKey: ["card-counters", selectedId],
    queryFn: () => matchupApi.counters(selectedId!),
    enabled: !!selectedId,
    staleTime: 5 * 60 * 1000,
  });

  const cards: MatchupCard[] = cardsData?.cards ?? [];

  const filtered = useMemo(() => {
    if (!search.trim()) return cards;
    const q = search.toLowerCase();
    return cards.filter(c => c.name.toLowerCase().includes(q));
  }, [cards, search]);

  const selectedCard = cards.find(c => c.id === selectedId) ?? null;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="px-1">
        <h1 className="text-xl font-bold" style={{ color: "var(--text-1)" }}>Card Counters</h1>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-2)" }}>
          Selecione uma carta para ver o que a counter e o que ela countera.
        </p>
      </div>

      {/* Card picker */}
      <div className="card space-y-3">
        <input
          type="text"
          placeholder="Buscar carta..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full rounded-lg px-3 py-2 text-[13px] outline-none focus:ring-2"
          style={{ border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text-1)" }}
        />
        <div
          className="grid gap-1.5 overflow-y-auto"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(60px, 1fr))", maxHeight: 200 }}
        >
          {(filtered.length ? filtered : cards).map(card => {
            const active = selectedId === card.id;
            return (
              <button
                key={card.id}
                onClick={() => { setSelectedId(card.id); setSearch(""); }}
                title={card.name}
                className="flex flex-col items-center gap-0.5 p-1.5 rounded-lg transition-all"
                style={{
                  border: `2px solid ${active ? "var(--purple)" : "transparent"}`,
                  background: active ? "var(--purple-light)" : "transparent",
                }}
                onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "var(--surface-2)"; }}
                onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              >
                {card.icon_url
                  ? <img src={card.icon_url} alt={card.name} className="w-9 h-9 object-contain" />
                  : <div className="w-9 h-9 rounded" style={{ background: "var(--surface-3)" }} />
                }
                <span className="text-[9px] text-center leading-tight w-full truncate" style={{ color: active ? "var(--purple)" : "var(--text-3)" }}>
                  {card.name.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results */}
      {!selectedId && (
        <EmptyState title="Selecione uma carta" description="Escolha uma carta acima para ver seus counters." />
      )}

      {selectedId && (isLoading || isFetching) && !counters && (
        <div className="space-y-3">
          <Skeleton className="h-14 rounded-xl w-full" />
          <Skeleton className="h-14 rounded-xl w-full" />
          <Skeleton className="h-14 rounded-xl w-full" />
          <Skeleton className="h-14 rounded-xl w-full" />
          <Skeleton className="h-14 rounded-xl w-full" />
        </div>
      )}

      {counters && selectedId && (
        <div className="flex justify-end">
          <button
            onClick={() => navigate(`/card/${selectedId}`)}
            className="flex items-center gap-1.5 text-[12px] font-medium transition-colors"
            style={{ color: "var(--purple)" }}
            onMouseEnter={e => (e.currentTarget.style.opacity = "0.75")}
            onMouseLeave={e => (e.currentTarget.style.opacity = "1")}
          >
            <ExternalLink size={13} />
            Ver página completa
          </button>
        </div>
      )}

      {counters && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Beaten by */}
          <div className="card overflow-hidden p-0">
            <div
              className="flex items-center gap-2 px-4 py-3 font-semibold text-[13px]"
              style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--wr-vlow)" }}
            >
              <Shield size={14} />
              {selectedCard?.name ?? "Carta"} perde para...
              <span className="ml-auto text-[11px] font-normal" style={{ color: "var(--text-3)" }}>
                {counters.beaten_by.length} cartas
              </span>
            </div>
            {counters.beaten_by.length === 0 ? (
              <div className="px-4 py-6 text-center text-[13px]" style={{ color: "var(--text-2)" }}>
                Sem dados suficientes
              </div>
            ) : (
              counters.beaten_by.map(c => (
                <CounterRow key={c.id} card={c} label="win rate deles" />
              ))
            )}
          </div>

          {/* Beats */}
          <div className="card overflow-hidden p-0">
            <div
              className="flex items-center gap-2 px-4 py-3 font-semibold text-[13px]"
              style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--green)" }}
            >
              <Swords size={14} />
              {selectedCard?.name ?? "Carta"} bate em...
              <span className="ml-auto text-[11px] font-normal" style={{ color: "var(--text-3)" }}>
                {counters.beats.length} cartas
              </span>
            </div>
            {counters.beats.length === 0 ? (
              <div className="px-4 py-6 text-center text-[13px]" style={{ color: "var(--text-2)" }}>
                Sem dados suficientes
              </div>
            ) : (
              counters.beats.map(c => (
                <CounterRow key={c.id} card={c} label="win rate nosso" />
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
