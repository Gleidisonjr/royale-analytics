import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { metaApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { WinRateBar } from "../components/charts/WinRateBar";
import { MetaScatter } from "../components/charts/MetaScatter";
import { RarityBadge } from "../components/ui/RarityBadge";
import { LoadingSkeleton, CardSkeleton } from "../components/ui/LoadingSkeleton";

const TROPHY_RANGES = ["Todos", "<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"];
const SORT_OPTIONS  = [
  { value: "win_rate",    label: "Win Rate"  },
  { value: "usage_rate",  label: "Usage"     },
  { value: "games_played",label: "Jogos"     },
];

const QUADRANT_STYLES: Record<string, string> = {
  "Dominante":     "bg-red-900/40 text-red-300 border border-red-700/40",
  "Nichada":       "bg-green-900/40 text-green-300 border border-green-700/40",
  "Popular fraca": "bg-amber-900/40 text-amber-300 border border-amber-700/40",
  "Negligenciada": "bg-slate-700/40 text-slate-400 border border-slate-600/40",
};

type SortDir = "asc" | "desc";

export function MetaDashboard() {
  const [trophy, setTrophy]   = useState("Todos");
  const [sortBy, setSortBy]   = useState("win_rate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [tab, setTab]         = useState<"bar" | "scatter">("bar");

  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary });
  const { data: cards, isLoading } = useQuery({
    queryKey: ["cards", trophy, sortBy],
    queryFn:  () => metaApi.cardsByTrophy(trophy === "Todos" ? undefined : trophy),
  });
  const { data: scatter } = useQuery({
    queryKey: ["scatter"],
    queryFn:  () => metaApi.scatter(200),
  });

  const filteredCards = cards
    ? [...cards]
        .filter(c => c.games_played >= 100)
        .sort((a, b) => {
          const mult = sortDir === "desc" ? -1 : 1;
          return mult * ((a as any)[sortBy] - (b as any)[sortBy]);
        })
    : [];

  function handleSort(col: string) {
    if (col === sortBy) {
      setSortDir(d => d === "desc" ? "asc" : "desc");
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  }

  function SortIcon({ col }: { col: string }) {
    if (col !== sortBy) return <ChevronsUpDown size={12} className="text-slate-600 ml-1 inline" />;
    return sortDir === "desc"
      ? <ChevronDown size={12} className="text-[#f5a623] ml-1 inline" />
      : <ChevronUp   size={12} className="text-[#f5a623] ml-1 inline" />;
  }

  return (
    <div className="space-y-6">

      {/* ── Header stats ──────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {summary ? (
          <>
            <StatCard label="Batalhas analisadas"  value={summary.total_battles}                  sub={`${summary.period_start} → ${summary.period_end}`} accent="gold"  />
            <StatCard label="Arenas cobertas"       value={summary.total_arenas}                   sub="20 arenas do ladder"                               accent="blue"  />
            <StatCard label="Elixir médio (winner)" value={summary.avg_elixir_winner.toFixed(2)}   sub="Custo médio dos decks vencedores"                  accent="green" />
            <StatCard label="Total de cartas"       value={summary.total_cards}                    sub="Catálogo completo analisado"                       accent="blue"  />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        )}
      </div>

      {/* ── Filtros ───────────────────────────────────── */}
      <div className="card flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-semibold">Troféus</span>
          <div className="flex gap-1.5 flex-wrap">
            {TROPHY_RANGES.map(t => (
              <button
                key={t}
                onClick={() => setTrophy(t)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ${
                  trophy === t
                    ? "bg-[#f5a623] text-black shadow-[0_0_10px_rgba(245,166,35,0.35)]"
                    : "bg-[#21262d] text-slate-300 hover:bg-[#2d333b] hover:text-white border border-[#30363d]/60"
                }`}
              >
                {trophy === t && (
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-black/50" />
                )}
                <span className={trophy === t ? "ml-1.5" : ""}>{t}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-semibold">Ordenar</span>
          <select
            value={sortBy}
            onChange={e => { setSortBy(e.target.value); setSortDir("desc"); }}
            className="bg-[#21262d] border border-[#30363d] text-slate-200 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#f5a623]/60 transition-colors"
          >
            {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      {/* ── Chart Tabs ────────────────────────────────── */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-bold text-white text-base">
              {tab === "bar" ? "Win Rate por Carta" : "Meta — Usage vs Win Rate"}
              {trophy !== "Todos" && (
                <span className="ml-2 text-sm text-[#f5a623] font-normal">[{trophy}]</span>
              )}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {tab === "bar"
                ? "Top 20 cartas ordenadas por win rate. Cores = raridade."
                : "Cada ponto é uma carta. Quadrantes definem o papel no meta."}
            </p>
          </div>

          <div className="flex rounded-lg overflow-hidden border border-[#30363d]">
            {(["bar", "scatter"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  tab === t
                    ? "bg-[#f5a623] text-black"
                    : "bg-[#21262d] text-slate-400 hover:text-slate-200"
                }`}
              >
                {t === "bar" ? "Barras" : "Scatter"}
              </button>
            ))}
          </div>
        </div>

        {/* Loading skeleton for chart */}
        {isLoading && (
          <div className="space-y-2 py-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <LoadingSkeleton height={10} width={100} rounded="sm" />
                <LoadingSkeleton height={24} width={`${40 + Math.random() * 40}%`} rounded="sm" />
              </div>
            ))}
          </div>
        )}

        {!isLoading && tab === "bar" && filteredCards.length === 0 && (
          <div className="h-48 flex flex-col items-center justify-center gap-3 text-slate-500">
            <div className="w-10 h-10 rounded-full bg-[#21262d] flex items-center justify-center text-xl">📊</div>
            <p className="text-sm font-medium">Sem dados para este filtro</p>
            <p className="text-xs">Tente outra faixa de troféus ou aguarde o carregamento</p>
          </div>
        )}

        {!isLoading && tab === "bar" && filteredCards.length > 0 && (
          <WinRateBar data={filteredCards} />
        )}

        {tab === "scatter" && scatter && <MetaScatter data={scatter} />}
        {tab === "scatter" && !scatter && (
          <div className="space-y-4 py-4">
            <LoadingSkeleton height={320} rounded="lg" />
          </div>
        )}
      </div>

      {/* ── Detailed table ────────────────────────────── */}
      {!isLoading && tab === "bar" && filteredCards.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-white">Tabela Completa</h2>
            <span className="text-xs text-slate-500 bg-[#21262d] px-3 py-1 rounded-full">
              {filteredCards.length} cartas
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-slate-500 uppercase tracking-widest border-b border-[#30363d]">
                  <th className="pb-3 pr-3 w-8">#</th>
                  <th className="pb-3 pr-3 sticky left-0 bg-[#161b22] z-10">Carta</th>
                  <th className="pb-3 pr-3">Raridade</th>
                  <th className="pb-3 pr-3">Quadrante</th>
                  <th className="pb-3 text-right pr-3 text-[10px] text-slate-500 uppercase tracking-widest">
                    IC 95%
                  </th>
                  <th
                    className="pb-3 text-right cursor-pointer hover:text-slate-300 transition-colors pr-3 select-none"
                    onClick={() => handleSort("win_rate")}
                  >
                    Win Rate <SortIcon col="win_rate" />
                  </th>
                  <th
                    className="pb-3 text-right cursor-pointer hover:text-slate-300 transition-colors pr-3 select-none"
                    onClick={() => handleSort("usage_rate")}
                  >
                    Usage <SortIcon col="usage_rate" />
                  </th>
                  <th
                    className="pb-3 text-right cursor-pointer hover:text-slate-300 transition-colors pr-3 select-none"
                    onClick={() => handleSort("games_played")}
                  >
                    Jogos <SortIcon col="games_played" />
                  </th>
                  <th
                    className="pb-3 text-right cursor-pointer hover:text-slate-300 transition-colors select-none"
                    onClick={() => handleSort("elixir")}
                  >
                    Elixir <SortIcon col="elixir" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCards.map((card, i) => (
                  <tr
                    key={card.card_id}
                    className={`border-b border-[#30363d]/30 hover:bg-white/[0.025] transition-colors group ${
                      i % 2 === 0 ? "" : "bg-white/[0.012]"
                    }`}
                  >
                    <td className="py-2.5 pr-3 text-slate-600 font-mono text-xs w-8">{i + 1}</td>

                    {/* Sticky card name column */}
                    <td className="py-2.5 pr-3 sticky left-0 bg-[#161b22] group-hover:bg-[#1a2028] z-10 transition-colors">
                      <div className="flex items-center gap-2.5">
                        {card.icon_url && (
                          <img
                            src={card.icon_url}
                            alt={card.card_name}
                            className="w-8 h-8 object-contain flex-shrink-0 drop-shadow-sm"
                          />
                        )}
                        <span className="font-medium text-slate-100 text-[13px]">{card.card_name}</span>
                      </div>
                    </td>

                    <td className="py-2.5 pr-3">
                      <RarityBadge rarity={card.rarity} />
                    </td>

                    <td className="py-2.5 pr-3">
                      {card.quadrant ? (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${QUADRANT_STYLES[card.quadrant] ?? "bg-slate-700/40 text-slate-400"}`}>
                          {card.quadrant}
                        </span>
                      ) : (
                        <span className="text-slate-700 text-xs">—</span>
                      )}
                    </td>

                    <td className="py-2.5 text-right pr-3 font-mono text-[11px] text-slate-500 tabular-nums">
                      {card.wilson_ci_low != null && card.wilson_ci_high != null
                        ? `${(card.wilson_ci_low * 100).toFixed(1)}–${(card.wilson_ci_high * 100).toFixed(1)}`
                        : "—"}
                    </td>
                    <td className="py-2.5 text-right pr-3">
                      <span className={`font-bold text-[13px] tabular-nums ${card.win_rate > 0.5 ? "text-[#3fb950]" : "text-[#f85149]"}`}>
                        {(card.win_rate * 100).toFixed(1)}%
                      </span>
                    </td>

                    <td className="py-2.5 text-right pr-3 font-mono text-slate-300 text-[13px] tabular-nums">
                      {(card.usage_rate * 100).toFixed(1)}%
                    </td>

                    <td className="py-2.5 text-right pr-3 text-slate-500 text-[13px] tabular-nums">
                      {card.games_played.toLocaleString()}
                    </td>

                    <td className="py-2.5 text-right">
                      <span className="text-[#f5a623] font-bold font-mono text-[13px]">{card.elixir}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
