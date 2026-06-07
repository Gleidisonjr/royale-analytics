import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { TrendingUp, TrendingDown, Swords, Zap, Trophy, ChevronUp, ChevronDown } from "lucide-react";
import { trendsApi, TrendCard } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

// ─── Types ────────────────────────────────────────────────────────────────────

type Window = "1d" | "7d" | "15d" | "30d" | "3m" | "6m" | "9m" | "12m";
type SortCol = "win_rate" | "appearances" | "usage_rate" | "elixir";

const WINDOWS: { id: Window; label: string }[] = [
  { id: "1d",  label: "1 dia" },
  { id: "7d",  label: "7 dias" },
  { id: "15d", label: "15 dias" },
  { id: "30d", label: "30 dias" },
  { id: "3m",  label: "3 meses" },
  { id: "6m",  label: "6 meses" },
  { id: "9m",  label: "9 meses" },
  { id: "12m", label: "12 meses" },
];

const CHART_COLORS = [
  "#7c3aed", "#10b981", "#f59e0b", "#ef4444", "#3b82f6",
  "#ec4899", "#14b8a6", "#f97316",
];

const RARITY_COLOR: Record<string, string> = {
  Common:    "var(--text-3)",
  Rare:      "#f59e0b",
  Epic:      "#7c3aed",
  Legendary: "#f97316",
  Champion:  "#ef4444",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({
  label, value, sub, icon: Icon, accent,
}: {
  label: string; value: string; sub?: string;
  icon: React.ElementType; accent?: string;
}) {
  return (
    <div
      className="rounded-xl p-4 flex flex-col gap-1.5"
      style={{ background: "#fff", border: "1px solid var(--border)" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
          {label}
        </span>
        <Icon size={14} style={{ color: accent || "var(--purple)" }} strokeWidth={2} />
      </div>
      <p className="text-[22px] font-bold leading-none" style={{ color: "var(--text-1)" }}>{value}</p>
      {sub && <p className="text-[12px]" style={{ color: "var(--text-2)" }}>{sub}</p>}
    </div>
  );
}

function CardHighlight({
  label, card, sub,
}: {
  label: string;
  card: { card_name: string; icon_url: string; elixir: number } | null | undefined;
  sub: string;
}) {
  return (
    <div
      className="rounded-xl p-4 flex flex-col gap-2"
      style={{ background: "#fff", border: "1px solid var(--border)" }}
    >
      <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
        {label}
      </span>
      {card ? (
        <div className="flex items-center gap-3">
          {card.icon_url ? (
            <img
              src={card.icon_url}
              alt={card.card_name}
              className="w-10 h-10 rounded-lg object-contain"
              style={{ background: "var(--surface-2)" }}
            />
          ) : (
            <div className="w-10 h-10 rounded-lg" style={{ background: "var(--surface-2)" }} />
          )}
          <div>
            <p className="text-[14px] font-semibold leading-tight" style={{ color: "var(--text-1)" }}>
              {card.card_name}
            </p>
            <p className="text-[12px] mt-0.5" style={{ color: "var(--text-2)" }}>{sub}</p>
          </div>
        </div>
      ) : (
        <p className="text-[13px]" style={{ color: "var(--text-3)" }}>Sem dados</p>
      )}
    </div>
  );
}

// ─── Custom tooltip for the line chart ────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-xl px-3 py-2.5 text-[12px] shadow-lg"
      style={{ background: "#fff", border: "1px solid var(--border)", minWidth: 140 }}
    >
      <p className="font-semibold mb-1.5" style={{ color: "var(--text-2)" }}>{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-semibold" style={{ color: "var(--text-1)" }}>
            {p.value != null ? pct(p.value) : "—"}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Sort header ──────────────────────────────────────────────────────────────

function SortTh({
  col, label, active, dir, onClick,
}: {
  col: SortCol; label: string; active: boolean; dir: "asc" | "desc"; onClick: () => void;
}) {
  return (
    <th
      className="px-3 py-2.5 text-left cursor-pointer select-none whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider"
      style={{ color: active ? "var(--purple)" : "var(--text-3)" }}
      onClick={onClick}
    >
      <span className="flex items-center gap-1">
        {label}
        {active
          ? (dir === "desc" ? <ChevronDown size={12} /> : <ChevronUp size={12} />)
          : <ChevronDown size={12} style={{ opacity: 0.3 }} />
        }
      </span>
    </th>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function ExplorePage() {
  const [window, setWindow]   = useState<Window>("7d");
  const [sortCol, setSortCol] = useState<SortCol>("win_rate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [minGames, setMinGames] = useState(100);

  const { data: summary, isLoading: loadSummary } = useQuery({
    queryKey:  ["trends-summary", window],
    queryFn:   () => trendsApi.summary(window),
    staleTime: 3 * 60 * 1000,
  });

  const { data: cards, isLoading: loadCards } = useQuery({
    queryKey:  ["trends-cards", window, minGames],
    queryFn:   () => trendsApi.cards({ window, limit: 121, sort_by: "appearances", min_games: minGames }),
    staleTime: 3 * 60 * 1000,
  });

  const { data: evolution, isLoading: loadEvo } = useQuery({
    queryKey:  ["trends-evolution", window],
    queryFn:   () => trendsApi.evolution({ window, top_n: 8 }),
    staleTime: 3 * 60 * 1000,
  });

  // ── Sort cards locally ─────────────────────────────────────────────────────
  const sorted = useMemo<TrendCard[]>(() => {
    if (!cards) return [];
    return [...cards].sort((a, b) => {
      const va = a[sortCol] as number;
      const vb = b[sortCol] as number;
      return sortDir === "desc" ? vb - va : va - vb;
    });
  }, [cards, sortCol, sortDir]);

  function handleSort(col: SortCol) {
    if (col === sortCol) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortCol(col); setSortDir("desc"); }
  }

  // ── Evolution chart data ───────────────────────────────────────────────────
  const chartData = useMemo(() => {
    if (!evolution) return [];
    return evolution.buckets.map(bucket => {
      const row: Record<string, any> = { bucket };
      evolution.series.forEach(s => {
        const pt = s.points.find(p => p.bucket === bucket);
        row[s.card_name] = pt?.win_rate ?? null;
      });
      return row;
    });
  }, [evolution]);

  // ── Date range label ───────────────────────────────────────────────────────
  const rangeLabel = summary
    ? `${fmtDate(summary.from_date)} — ${fmtDate(summary.to_date)}`
    : null;

  return (
    <div className="space-y-6">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold" style={{ color: "var(--text-1)" }}>
            Análise Exploratória
          </h1>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-2)" }}>
            Tendências e performance de cartas em {" "}
            {rangeLabel && <span className="font-medium">{rangeLabel}</span>}
          </p>
        </div>

        {/* Window picker */}
        <div className="flex flex-wrap gap-1.5">
          {WINDOWS.map(w => (
            <button
              key={w.id}
              onClick={() => setWindow(w.id)}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
              style={window === w.id ? {
                background: "var(--purple)",
                color: "#fff",
                boxShadow: "0 1px 4px rgba(124,58,237,0.35)",
              } : {
                background: "var(--surface-2)",
                color: "var(--text-2)",
                border: "1px solid var(--border)",
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Summary stat cards ──────────────────────────────────────────────── */}
      {loadSummary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Batalhas"
            value={summary?.total_battles.toLocaleString("pt-BR") ?? "—"}
            sub={`no período`}
            icon={Swords}
            accent="var(--purple)"
          />
          <StatCard
            label="Elixir médio (vitória)"
            value={summary?.avg_winner_elixir.toFixed(2) ?? "—"}
            sub="do deck vencedor"
            icon={Zap}
            accent="#f59e0b"
          />
          <StatCard
            label="Coroas por batalha"
            value={summary?.avg_crowns.toFixed(2) ?? "—"}
            sub="média do vencedor"
            icon={Trophy}
            accent="#10b981"
          />
          <StatCard
            label="Taxa 3 coroas"
            value={summary ? pct(summary.three_crown_rate) : "—"}
            sub="das batalhas"
            icon={TrendingUp}
            accent="#ef4444"
          />
        </div>
      )}

      {/* ── Highlight cards (most used + best win rate) ──────────────────── */}
      {loadSummary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CardHighlight
            label="Carta mais usada"
            card={summary?.most_used_card}
            sub={summary?.most_used_card
              ? `${summary.most_used_card.appearances.toLocaleString("pt-BR")} aparições`
              : ""}
          />
          <CardHighlight
            label="Maior win rate"
            card={summary?.best_winrate_card}
            sub={summary?.best_winrate_card
              ? `${pct(summary.best_winrate_card.win_rate ?? 0)} de vitória · ${summary.best_winrate_card.appearances?.toLocaleString("pt-BR")} usos`
              : ""}
          />
        </div>
      )}

      {/* ── Win rate evolution chart ─────────────────────────────────────── */}
      <div
        className="rounded-xl p-5"
        style={{ background: "#fff", border: "1px solid var(--border)" }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-1)" }}>
              Evolução do Win Rate
            </h2>
            <p className="text-[12px]" style={{ color: "var(--text-2)" }}>
              Top 8 cartas por uso · agrupado {window === "1d" || window === "7d" || window === "15d" || window === "30d" ? "por dia" : "por semana"}
            </p>
          </div>
        </div>

        {loadEvo ? (
          <Skeleton className="h-64 w-full rounded-lg" />
        ) : chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center" style={{ color: "var(--text-3)" }}>
            Sem dados para o período selecionado
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="bucket"
                tick={{ fontSize: 11, fill: "var(--text-3)" }}
                tickFormatter={v => {
                  const d = new Date(v);
                  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
                }}
              />
              <YAxis
                domain={[0.3, 0.7]}
                tickFormatter={v => `${(v * 100).toFixed(0)}%`}
                tick={{ fontSize: 11, fill: "var(--text-3)" }}
                width={40}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: 12, color: "var(--text-2)", paddingTop: 12 }}
              />
              {evolution?.series.map((s, i) => (
                <Line
                  key={s.card_id}
                  type="monotone"
                  dataKey={s.card_name}
                  stroke={CHART_COLORS[i % CHART_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Card performance table ───────────────────────────────────────── */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ background: "#fff", border: "1px solid var(--border)" }}
      >
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
             style={{ borderBottom: "1px solid var(--border)" }}>
          <div>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-1)" }}>
              Performance por Carta
            </h2>
            <p className="text-[12px]" style={{ color: "var(--text-2)" }}>
              {sorted.length} cartas · mín. {minGames} aparições
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[12px]" style={{ color: "var(--text-2)" }}>Mín. usos:</label>
            <select
              value={minGames}
              onChange={e => setMinGames(Number(e.target.value))}
              className="text-[12px] rounded-lg px-2.5 py-1.5 outline-none"
              style={{
                border: "1px solid var(--border)",
                background: "var(--surface-2)",
                color: "var(--text-1)",
              }}
            >
              {[50, 100, 200, 500, 1000].map(v => (
                <option key={v} value={v}>{v.toLocaleString("pt-BR")}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loadCards ? (
            <div className="p-5 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-lg" />
              ))}
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider w-8"
                      style={{ color: "var(--text-3)" }}>#</th>
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-3)" }}>Carta</th>
                  <SortTh col="win_rate"    label="Win Rate"  active={sortCol === "win_rate"}    dir={sortDir} onClick={() => handleSort("win_rate")} />
                  <SortTh col="usage_rate"  label="Uso"       active={sortCol === "usage_rate"}  dir={sortDir} onClick={() => handleSort("usage_rate")} />
                  <SortTh col="appearances" label="Aparições" active={sortCol === "appearances"} dir={sortDir} onClick={() => handleSort("appearances")} />
                  <SortTh col="elixir"      label="Elixir"    active={sortCol === "elixir"}      dir={sortDir} onClick={() => handleSort("elixir")} />
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-3)" }}>Raridade</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((card, i) => {
                  const wr = card.win_rate;
                  const wrColor = wr >= 0.55 ? "var(--green)"
                    : wr <= 0.45 ? "var(--red)"
                    : "var(--text-1)";
                  return (
                    <tr
                      key={card.card_id}
                      style={{ borderBottom: "1px solid var(--border)" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                    >
                      <td className="px-3 py-2.5 text-[12px]" style={{ color: "var(--text-3)" }}>
                        {i + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {card.icon_url ? (
                            <img
                              src={card.icon_url}
                              alt={card.card_name}
                              className="w-8 h-8 rounded-md object-contain"
                              style={{ background: "var(--surface-2)" }}
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-md" style={{ background: "var(--surface-2)" }} />
                          )}
                          <span className="text-[13px] font-medium" style={{ color: "var(--text-1)" }}>
                            {card.card_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold tabular-nums" style={{ color: wrColor }}>
                            {pct(wr)}
                          </span>
                          {wr >= 0.55 && <TrendingUp size={12} style={{ color: "var(--green)" }} />}
                          {wr <= 0.45 && <TrendingDown size={12} style={{ color: "var(--red)" }} />}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>
                        {pct(card.usage_rate)}
                      </td>
                      <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>
                        {card.appearances.toLocaleString("pt-BR")}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <Zap size={11} style={{ color: "#f59e0b" }} />
                          <span className="text-[13px] font-medium tabular-nums" style={{ color: "var(--text-2)" }}>
                            {card.elixir}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant="outline"
                          className="text-[11px] font-medium border-0 px-2 py-0.5"
                          style={{
                            background: "var(--surface-2)",
                            color: RARITY_COLOR[card.rarity] || "var(--text-3)",
                          }}
                        >
                          {card.rarity || "—"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

    </div>
  );
}
