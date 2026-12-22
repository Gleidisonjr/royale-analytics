import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { metaApi, trendsApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { WinRateBar } from "../components/charts/WinRateBar";
import { MetaScatter } from "../components/charts/MetaScatter";
import { RarityBadge } from "../components/ui/RarityBadge";
import { LoadingSkeleton, CardSkeleton } from "../components/ui/LoadingSkeleton";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";
import { ElixirGem } from "../components/ui/ElixirGem";
import { Badge } from "@/components/ui/badge";

const TROPHY_RANGES = ["Todos", "<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"];

const QUADRANT_BADGE: Record<string, { label: string; style: React.CSSProperties }> = {
  "Dominante":     { label: "Dominante",     style: { background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" } },
  "Nichada":       { label: "Nichada",       style: { background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" } },
  "Popular fraca": { label: "Popular fraca", style: { background: "#fffbeb", color: "#d97706", border: "1px solid #fde68a" } },
  "Negligenciada": { label: "Negligenciada", style: { background: "#f8fafc", color: "#64748b", border: "1px solid #e2e8f0" } },
};

type SortDir = "asc" | "desc";

export function MetaDashboard() {
  const [trophy, setTrophy]   = useState("Todos");
  const [sortBy, setSortBy]   = useState("win_rate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [tab, setTab]         = useState<"bar" | "scatter">("bar");

  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary });
  const { data: trendSummary } = useQuery({
    queryKey: ["trends-summary-7d"],
    queryFn:  () => trendsApi.summary("7d"),
    staleTime: 10 * 60 * 1000,
  });
  const { data: cards, isLoading, isError } = useQuery({
    queryKey: ["cards", trophy],
    queryFn:  () => metaApi.cardsByTrophy(trophy === "Todos" ? undefined : trophy),
  });
  const { data: scatter } = useQuery({
    queryKey: ["scatter"],
    queryFn:  () => metaApi.scatter(200),
  });

  const filteredCards = cards
    ? [...cards]
        .filter(c => c.games_played >= 30)
        .sort((a, b) => {
          const mult = sortDir === "desc" ? -1 : 1;
          return mult * ((a as unknown as Record<string, number>)[sortBy] - (b as unknown as Record<string, number>)[sortBy]);
        })
    : [];

  function handleSort(col: string) {
    if (col === sortBy) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortBy(col); setSortDir("desc"); }
  }

  function SortIcon({ col }: { col: string }) {
    if (col !== sortBy) return <ChevronsUpDown size={11} className="ml-1 inline opacity-30" />;
    return sortDir === "desc"
      ? <ChevronDown size={11} className="ml-1 inline" style={{ color: "var(--purple)" }} />
      : <ChevronUp   size={11} className="ml-1 inline" style={{ color: "var(--purple)" }} />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Card Meta Analysis"
        description="Win rates e usage rates calculados de batalhas reais. Atualiza a cada 6h via API oficial Supercell."
        lastUpdated={summary?.period_end}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {summary ? (
          <>
            <StatCard label="Batalhas analisadas" value={summary.total_battles}
              sub={`${summary.period_start} → ${summary.period_end}`} accent="purple" />
            <StatCard label="Elixir médio — winners" value={summary.avg_elixir_winner.toFixed(2)}
              sub={`Losers: ${summary.avg_elixir_loser.toFixed(2)}`} accent="purple" />
            <StatCard label="Cartas no catálogo" value={summary.total_cards}
              sub="Todas com ≥100 jogos" accent="green" />
            <StatCard label="Arenas cobertas" value={summary.total_arenas}
              sub="Goblin Stadium → Path of Legends" accent="gold" />
          </>
        ) : Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>

      {/* Meta Report — destaques da semana */}
      {trendSummary && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>
              Destaques da semana
            </h2>
            {trendSummary.from_date && (
              <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                {new Date(trendSummary.from_date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                {" – "}
                {trendSummary.to_date
                  ? new Date(trendSummary.to_date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
                  : "hoje"}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {/* Carta mais usada */}
            {trendSummary.most_used_card && (
              <div
                className="rounded-xl p-3 flex items-center gap-3"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
              >
                {trendSummary.most_used_card.icon_url && (
                  <img src={trendSummary.most_used_card.icon_url} alt={trendSummary.most_used_card.card_name} className="w-10 h-10 object-contain flex-shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-3)" }}>Mais usada</p>
                  <p className="font-bold text-[13px] truncate" style={{ color: "var(--text-1)" }}>{trendSummary.most_used_card.card_name}</p>
                  <p className="text-[11px]" style={{ color: "var(--text-2)" }}>
                    {trendSummary.most_used_card.appearances?.toLocaleString("pt-BR")} usos
                  </p>
                </div>
              </div>
            )}
            {/* Maior win rate */}
            {trendSummary.best_winrate_card && (
              <div
                className="rounded-xl p-3 flex items-center gap-3"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
              >
                {trendSummary.best_winrate_card.icon_url && (
                  <img src={trendSummary.best_winrate_card.icon_url} alt={trendSummary.best_winrate_card.card_name} className="w-10 h-10 object-contain flex-shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-3)" }}>Maior Win Rate</p>
                  <p className="font-bold text-[13px] truncate" style={{ color: "var(--text-1)" }}>{trendSummary.best_winrate_card.card_name}</p>
                  <p className="text-[11px] font-semibold" style={{ color: "var(--green)" }}>
                    {trendSummary.best_winrate_card.win_rate != null
                      ? `${(trendSummary.best_winrate_card.win_rate * 100).toFixed(1)}%`
                      : "—"}
                  </p>
                </div>
              </div>
            )}
            {/* Taxa 3 coroas */}
            <StatCard
              label="Taxa 3 Coroas"
              value={`${(trendSummary.three_crown_rate * 100).toFixed(1)}%`}
              accent="gold"
            />
            {/* Media de coroas */}
            <StatCard
              label="Media de Coroas"
              value={trendSummary.avg_crowns.toFixed(2)}
              accent="purple"
            />
          </div>
        </div>
      )}

      {/* Filters */}
      <div
        className="rounded-xl flex flex-wrap items-center gap-4 px-4 py-3"
        style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-widest font-semibold flex-shrink-0" style={{ color: "var(--text-3)" }}>
            Troféus
          </span>
          <div className="flex gap-1 flex-wrap">
            {TROPHY_RANGES.map(t => (
              <button
                key={t}
                onClick={() => setTrophy(t)}
                className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
                style={trophy === t
                  ? { background: "var(--purple)", color: "#fff", boxShadow: "0 1px 3px rgba(124,58,237,0.3)" }
                  : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }
                }
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto flex-shrink-0">
          <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
            Ordenar
          </span>
          <select
            value={sortBy}
            onChange={e => { setSortBy(e.target.value); setSortDir("desc"); }}
            className="text-[12px] rounded-lg px-3 py-1.5 focus:outline-none transition-colors cursor-pointer"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-1)" }}
          >
            <option value="win_rate">Win Rate</option>
            <option value="usage_rate">Usage</option>
            <option value="games_played">Jogos</option>
            <option value="elixir">Elixir</option>
          </select>
        </div>
      </div>

      {/* Chart */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-bold text-[15px]" style={{ color: "var(--text-1)" }}>
              {tab === "bar" ? "Win Rate por Carta" : "Meta — Usage vs Win Rate"}
              {trophy !== "Todos" && (
                <span className="ml-2 text-[13px] font-normal" style={{ color: "var(--purple)" }}>[{trophy}]</span>
              )}
            </h2>
            <p className="text-[12px] mt-0.5" style={{ color: "var(--text-3)" }}>
              {tab === "bar" ? "Top 20 por win rate · cor = raridade" : "Quadrantes: Dominante · Nichada · Popular fraca · Negligenciada"}
            </p>
          </div>
          <div className="flex rounded-lg overflow-hidden" style={{ border: "1px solid var(--border)" }}>
            {(["bar", "scatter"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="px-4 py-1.5 text-[12px] font-semibold transition-all"
                style={tab === t
                  ? { background: "var(--purple)", color: "#fff" }
                  : { background: "var(--surface)", color: "var(--text-2)" }
                }
              >
                {t === "bar" ? "Barras" : "Scatter"}
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="space-y-2 py-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <LoadingSkeleton height={10} width={100} rounded="sm" />
                <LoadingSkeleton height={20} width={`${40 + i * 5}%`} rounded="sm" />
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="h-40 flex flex-col items-center justify-center gap-2" style={{ color: "var(--text-3)" }}>
            <p className="text-2xl">⚠️</p>
            <p className="text-sm font-medium">API indisponível — tente em instantes</p>
          </div>
        )}

        {!isLoading && !isError && tab === "bar" && filteredCards.length === 0 && (
          <div className="h-40 flex flex-col items-center justify-center gap-2" style={{ color: "var(--text-3)" }}>
            <p className="text-2xl">📊</p>
            <p className="text-sm font-medium">Sem dados para este filtro</p>
          </div>
        )}

        {!isLoading && !isError && tab === "bar" && filteredCards.length > 0 && <WinRateBar data={filteredCards} />}
        {tab === "scatter" && scatter && <MetaScatter data={scatter} />}
        {tab === "scatter" && !scatter && !isError && <LoadingSkeleton height={320} rounded="lg" />}
        {tab === "scatter" && !scatter && isError && (
          <div className="h-[320px] flex flex-col items-center justify-center gap-2" style={{ color: "var(--text-3)" }}>
            <p className="text-2xl">⚠️</p>
            <p className="text-sm font-medium">API indisponível — tente em instantes</p>
          </div>
        )}
      </div>

      {/* Table */}
      {!isLoading && !isError && tab === "bar" && filteredCards.length > 0 && (
        <div className="rounded-xl overflow-hidden" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          {/* Table header bar */}
          <div
            className="flex items-center justify-between px-5 py-3.5"
            style={{ borderBottom: "1px solid var(--border)" }}
          >
            <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>Tabela Completa</h2>
            <span
              className="text-[11px] px-2.5 py-1 rounded-lg font-medium"
              style={{ background: "var(--surface-2)", color: "var(--text-3)" }}
            >
              {filteredCards.length} cartas · {sortBy === "win_rate" ? "win rate" : sortBy}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr
                  className="text-left text-[10px] uppercase tracking-widest"
                  style={{ color: "var(--text-3)", borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}
                >
                  <th className="py-3 px-4 w-8 font-semibold">#</th>
                  <th className="py-3 pl-0 pr-4 font-semibold">Carta</th>
                  <th className="py-3 pr-4 font-semibold">Raridade</th>
                  <th className="py-3 pr-4 font-semibold">Tier</th>
                  <th className="py-3 pr-4 font-semibold text-right">IC 95%</th>
                  <th className="py-3 pr-4 font-semibold text-right cursor-pointer select-none hover:text-gray-700 transition-colors" onClick={() => handleSort("win_rate")}>
                    Win Rate <SortIcon col="win_rate" />
                  </th>
                  <th className="py-3 pr-4 font-semibold text-right cursor-pointer select-none hover:text-gray-700 transition-colors" onClick={() => handleSort("usage_rate")}>
                    Usage <SortIcon col="usage_rate" />
                  </th>
                  <th className="py-3 pr-4 font-semibold text-right cursor-pointer select-none hover:text-gray-700 transition-colors" onClick={() => handleSort("games_played")}>
                    Jogos <SortIcon col="games_played" />
                  </th>
                  <th className="py-3 pr-5 font-semibold text-right cursor-pointer select-none hover:text-gray-700 transition-colors" onClick={() => handleSort("elixir")}>
                    Elixir <SortIcon col="elixir" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCards.map((card, i) => (
                  <tr
                    key={card.card_id}
                    className="group transition-colors"
                    style={{ borderBottom: "1px solid var(--border)" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}
                  >
                    <td className="py-3 px-4 font-mono text-[11px]" style={{ color: i < 3 ? "var(--purple)" : "var(--text-3)" }}>
                      {i < 3 ? <strong>{i + 1}</strong> : i + 1}
                    </td>

                    <td className="py-2.5 pl-0 pr-4">
                      <div className="flex items-center gap-2.5">
                        {card.icon_url
                          ? <img src={card.icon_url} alt={card.card_name} className="w-8 h-8 object-contain flex-shrink-0 rounded" />
                          : <div className="w-8 h-8 rounded flex-shrink-0" style={{ background: "var(--surface-3)" }} />
                        }
                        <span className="font-semibold text-[13px]" style={{ color: "var(--text-1)" }}>
                          {card.card_name}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 pr-4"><RarityBadge rarity={card.rarity} /></td>

                    <td className="py-2.5 pr-4">
                      {card.quadrant
                        ? <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap"
                            style={QUADRANT_BADGE[card.quadrant]?.style}>
                            {card.quadrant}
                          </span>
                        : <span style={{ color: "var(--text-3)" }}>—</span>
                      }
                    </td>

                    <td className="py-2.5 pr-4 text-right font-mono text-[11px] tabular-nums" style={{ color: "var(--text-3)" }}>
                      {card.wilson_ci_low != null && card.wilson_ci_high != null
                        ? `${(card.wilson_ci_low * 100).toFixed(1)}–${(card.wilson_ci_high * 100).toFixed(1)}`
                        : "—"}
                    </td>

                    <td className="py-2.5 pr-4 text-right">
                      <WinRateCell wr={card.win_rate} showBar />
                    </td>

                    <td className="py-2.5 pr-4">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-12 h-1.5 rounded-full flex-shrink-0" style={{ background: "var(--border)" }}>
                          <div className="h-full rounded-full" style={{
                            width: `${Math.min(card.usage_rate * 5 * 100, 100)}%`,
                            background: "var(--purple)",
                          }} />
                        </div>
                        <span className="font-mono text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>
                          {(card.usage_rate * 100).toFixed(1)}%
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 pr-4 text-right font-mono text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>
                      {card.games_played.toLocaleString()}
                    </td>

                    <td className="py-2.5 pr-5 text-right">
                      <ElixirGem cost={card.elixir} />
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
