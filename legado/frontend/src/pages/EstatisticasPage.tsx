import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid, ReferenceLine, Cell,
  PieChart, Pie,
} from "recharts";
import {
  TrendingUp, TrendingDown, Swords, Zap, Trophy, ChevronUp, ChevronDown,
  FlaskConical, BarChart2, Activity, Layers,
} from "lucide-react";
import { trendsApi, metaApi, TrendCard } from "@/lib/api";
import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/PageHeader";

// ─── Constants ────────────────────────────────────────────────────────────────

type Window = "1d" | "7d" | "15d" | "30d";
type SortCol = "win_rate" | "appearances" | "usage_rate" | "elixir";
type Tab = "stats" | "overview" | "hypotheses" | "cards" | "archetypes";

const WINDOWS: { id: Window; label: string }[] = [
  { id: "1d",  label: "1 dia" },
  { id: "7d",  label: "7 dias" },
  { id: "15d", label: "15 dias" },
  { id: "30d", label: "30 dias" },
];

const CHART_COLORS = [
  "#7c3aed","#10b981","#f59e0b","#ef4444","#3b82f6",
  "#ec4899","#14b8a6","#f97316",
];

const RARITY_COLOR: Record<string, string> = {
  Common: "var(--text-3)", Rare: "#f59e0b",
  Epic: "#7c3aed", Legendary: "#f97316", Champion: "#ef4444",
};

const TIER_ORDER = ["Baixo (<5k)", "Médio (5-7k)", "Alto (7-9k)", "Elite (9k+)"];
const TIER_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#7c3aed"];
const CROWN_COLORS_PIE = ["#2563eb", "#d97706", "#059669"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }
function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl p-5" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-1)" }}>{title}</h2>
        {subtitle && <p className="text-[12px] mt-0.5" style={{ color: "var(--text-2)" }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function HypothesisBadge({ confirmed }: { confirmed: boolean }) {
  return (
    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
      style={{
        background: confirmed ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
        color: confirmed ? "#10b981" : "#ef4444",
      }}>
      {confirmed ? "✓ Confirmada" : "✗ Rejeitada"}
    </span>
  );
}

function TrendStatCard({ label, value, sub, icon: Icon, accent }: {
  label: string; value: string; sub?: string; icon: React.ElementType; accent?: string;
}) {
  return (
    <div className="rounded-xl p-4 flex flex-col gap-1.5" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>{label}</span>
        <Icon size={14} style={{ color: accent || "var(--purple)" }} strokeWidth={2} />
      </div>
      <p className="text-[22px] font-bold leading-none" style={{ color: "var(--text-1)" }}>{value}</p>
      {sub && <p className="text-[12px]" style={{ color: "var(--text-2)" }}>{sub}</p>}
    </div>
  );
}

function CardHighlight({ label, card, sub }: {
  label: string;
  card: { card_name: string; icon_url: string; elixir: number } | null | undefined;
  sub: string;
}) {
  return (
    <div className="rounded-xl p-4 flex flex-col gap-2" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>{label}</span>
      {card ? (
        <div className="flex items-center gap-3">
          {card.icon_url
            ? <img src={card.icon_url} alt={card.card_name} className="w-10 h-10 rounded-lg object-contain" style={{ background: "var(--surface-2)" }} />
            : <div className="w-10 h-10 rounded-lg" style={{ background: "var(--surface-2)" }} />
          }
          <div>
            <p className="text-[14px] font-semibold leading-tight" style={{ color: "var(--text-1)" }}>{card.card_name}</p>
            <p className="text-[12px] mt-0.5" style={{ color: "var(--text-2)" }}>{sub}</p>
          </div>
        </div>
      ) : <p className="text-[13px]" style={{ color: "var(--text-3)" }}>Sem dados</p>}
    </div>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl px-3 py-2.5 text-[12px] shadow-lg" style={{ background: "#fff", border: "1px solid var(--border)", minWidth: 140 }}>
      <p className="font-semibold mb-1.5" style={{ color: "var(--text-2)" }}>{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey ?? p.name} className="flex items-center justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-semibold" style={{ color: "var(--text-1)" }}>
            {typeof p.value === "number"
              ? (p.value > 1 ? p.value.toLocaleString("pt-BR") : pct(p.value))
              : p.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function WindowPicker({ value, onChange }: { value: Window; onChange: (w: Window) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WINDOWS.map(w => (
        <button key={w.id} onClick={() => onChange(w.id)}
          className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
          style={value === w.id
            ? { background: "var(--purple)", color: "#fff", boxShadow: "0 1px 4px rgba(124,58,237,0.35)" }
            : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}>
          {w.label}
        </button>
      ))}
    </div>
  );
}

// ─── Aba Estatísticas (gráficos globais) ──────────────────────────────────────

function EstatisticasTab() {
  const { data: summary }    = useQuery({ queryKey: ["summary"],      queryFn: metaApi.summary    });
  const { data: crowns }     = useQuery({ queryKey: ["crowns"],       queryFn: metaApi.crowns     });
  const { data: elixir }     = useQuery({ queryKey: ["elixir"],       queryFn: metaApi.elixir     });
  const { data: levelsDeck } = useQuery({ queryKey: ["levels-deck"],  queryFn: metaApi.levelsDeck });

  const trophyData  = summary
    ? Object.entries(summary.trophy_ranges).map(([range, count]) => ({ range, count }))
    : [];
  const crownData   = crowns?.map(c => ({
    name: `${c.crowns} Coroa${c.crowns > 1 ? "s" : ""}`,
    count: c.count,
    pct: c.pct,
  })) ?? [];
  const elixirData  = elixir?.map(e => ({ elixir: e.elixir_mid, wr: e.win_rate, games: e.games })) ?? [];
  const deckLvlData = levelsDeck?.available
    ? levelsDeck.data.map(d => ({ level: d.deck_avg_level, wr: d.win_rate, games: d.games }))
    : [];

  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Total de batalhas"      value={summary.total_battles.toLocaleString()} accent="gold"   />
          <StatCard label="Elixir médio (winner)"  value={summary.avg_elixir_winner.toFixed(2)}  accent="green"  />
          <StatCard label="Elixir médio (loser)"   value={summary.avg_elixir_loser.toFixed(2)}   accent="red"    />
          <StatCard label="Arenas analisadas"      value={summary.total_arenas}                   accent="purple"   />
        </div>
      )}

      {/* Elixir vs Win Rate */}
      <div className="card">
        <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
          Custo Médio de Elixir × Win Rate
        </h2>
        <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
          Revela a faixa de elixir ótima no meta atual. Decks muito baratos ou muito caros tendem a perder mais.
        </p>
        {elixirData.length > 0 ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={elixirData} margin={{ top: 5, right: 20, left: 0, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="elixir" stroke="#e2e8f0"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${(v as number).toFixed(1)}`}
                label={{ value: "Elixir médio do deck", position: "insideBottom", offset: -14, fill: "#94a3b8", fontSize: 11 }}
              />
              <YAxis
                stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${((v as number) * 100).toFixed(0)}%`}
                domain={[0.44, 0.56]}
              />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0.5} stroke="#c7d2e4" strokeDasharray="4 2"
                label={{ value: "50%", fill: "#94a3b8", fontSize: 10, position: "right" }} />
              <Line type="monotone" dataKey="wr" name="Win Rate"
                stroke="var(--gold)" strokeWidth={2.5}
                dot={{ fill: "var(--gold)", r: 4 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <Skeleton className="h-52 rounded-lg" />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Crown Distribution */}
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>Distribuição de Coroas</h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Muitas vitórias por 3 coroas = meta agressivo.
          </p>
          {crownData.length > 0 ? (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="55%" height={200}>
                <PieChart>
                  <Pie data={crownData} cx="50%" cy="50%"
                    innerRadius={48} outerRadius={76} dataKey="count" paddingAngle={3}
                    label={(props: any) => `${((props.pct ?? props.percent ?? 0) * 100).toFixed(0)}%`}
                    labelLine={false}>
                    {crownData.map((_, i) => (
                      <Cell key={i} fill={CROWN_COLORS_PIE[i % CROWN_COLORS_PIE.length]} fillOpacity={0.9} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                    formatter={(v: unknown) => (v as number).toLocaleString()}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-3 flex-1">
                {crownData.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: CROWN_COLORS_PIE[i] }} />
                    <div>
                      <p className="text-[13px] font-medium" style={{ color: "var(--text-1)" }}>{c.name}</p>
                      <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
                        {c.count.toLocaleString()} · {(c.pct * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : <Skeleton className="h-48 rounded-lg" />}
        </div>

        {/* Trophy Range Distribution */}
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>Batalhas por Faixa de Troféus</h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Cobertura do dataset por faixa de habilidade.
          </p>
          {trophyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={trophyData} layout="vertical" margin={{ top: 0, right: 36, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 10 }}
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="range" stroke="none"
                  tick={{ fill: "#525f7f", fontSize: 11 }} width={36} />
                <Tooltip
                  contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                  formatter={(v: unknown) => (v as number).toLocaleString()} />
                <Bar dataKey="count" name="Batalhas" radius={[0, 4, 4, 0]}>
                  {trophyData.map((_, i) => (
                    <Cell key={i} fill={`hsl(${220 + i * 18}, 65%, 55%)`} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Skeleton className="h-48 rounded-lg" />}
        </div>
      </div>

      {/* Deck avg level vs win rate */}
      <div className="card">
        <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
          Nível Médio do Deck × Win Rate
        </h2>
        <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
          Win rate do vencedor por nível médio das 8 cartas.
          {!summary?.levels_available && (
            <span className="block mt-1" style={{ color: "var(--gold)" }}>
              Dados de nível indisponíveis neste dataset.
            </span>
          )}
        </p>
        {deckLvlData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={deckLvlData} margin={{ top: 5, right: 20, left: 0, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="level" stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 11 }}
                label={{ value: "Nível médio", position: "insideBottom", offset: -14, fill: "#94a3b8", fontSize: 11 }} />
              <YAxis stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${((v as number) * 100).toFixed(0)}%`} domain={[0.4, 0.65]} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0.5} stroke="#c7d2e4" strokeDasharray="4 2" />
              <Bar dataKey="wr" name="Win Rate" fill="var(--purple)" fillOpacity={0.85} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-32 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
            {summary?.levels_available === false ? "Sem dados de nível no dataset atual" : <Skeleton className="h-32 w-full rounded-lg" />}
          </div>
        )}
      </div>

      {/* Elixir winner vs loser */}
      {summary && (
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
            Elixir do Vencedor vs Perdedor
          </h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Comparação direta do custo médio de elixir.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="rounded-xl p-4 text-center" style={{ background: "var(--green-light)", border: "1px solid #a7f3d0" }}>
              <p className="text-3xl font-bold tabular-nums" style={{ color: "var(--green)" }}>
                {summary.avg_elixir_winner.toFixed(2)}
              </p>
              <p className="text-[12px] mt-1" style={{ color: "var(--text-3)" }}>Elixir médio — Vencedores</p>
            </div>
            <div className="rounded-xl p-4 text-center" style={{ background: "var(--red-light)", border: "1px solid #fecaca" }}>
              <p className="text-3xl font-bold tabular-nums" style={{ color: "var(--red)" }}>
                {summary.avg_elixir_loser.toFixed(2)}
              </p>
              <p className="text-[12px] mt-1" style={{ color: "var(--text-3)" }}>Elixir médio — Perdedores</p>
            </div>
            <div className="rounded-xl p-4 text-center col-span-2 md:col-span-1"
              style={{ background: "var(--gold-light)", border: "1px solid #fde68a" }}>
              <p className="text-3xl font-bold tabular-nums" style={{ color: "var(--gold)" }}>
                {summary.avg_elixir_winner > summary.avg_elixir_loser ? "+" : ""}
                {(summary.avg_elixir_winner - summary.avg_elixir_loser).toFixed(3)}
              </p>
              <p className="text-[12px] mt-1" style={{ color: "var(--text-3)" }}>Diferença winner − loser</p>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>
                {summary.avg_elixir_winner > summary.avg_elixir_loser
                  ? "Decks mais caros tendem a vencer"
                  : "Decks mais baratos tendem a vencer"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Aba Visão Geral (trends) ─────────────────────────────────────────────────

function OverviewTab({ window }: { window: Window }) {
  const { data: summary, isLoading: loadSummary } = useQuery({
    queryKey: ["trends-summary", window], queryFn: () => trendsApi.summary(window), staleTime: 3 * 60 * 1000,
  });
  const { data: evolution, isLoading: loadEvo } = useQuery({
    queryKey: ["trends-evolution", window], queryFn: () => trendsApi.evolution({ window, top_n: 8 }), staleTime: 3 * 60 * 1000,
  });
  const { data: diversity, isLoading: loadDiversity } = useQuery({
    queryKey: ["meta-diversity", window], queryFn: () => trendsApi.metaDiversity(window), staleTime: 5 * 60 * 1000,
  });
  const { data: cardTrendData, isLoading: loadCardTrend } = useQuery({
    queryKey: ["card-trending"], queryFn: trendsApi.cardTrending, staleTime: 5 * 60 * 1000,
  });
  const { data: snapshotData, isLoading: loadSnapshot } = useQuery({
    queryKey: ["meta-snapshot"], queryFn: trendsApi.metaSnapshot, staleTime: 5 * 60 * 1000,
  });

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

  const rangeLabel = summary ? `${fmtDate(summary.from_date)} — ${fmtDate(summary.to_date)}` : null;

  const metaShiftCards = cardTrendData
    ? [...(cardTrendData.risers ?? []), ...(cardTrendData.fallers ?? [])].filter(c => Math.abs(c.wr_delta) > 0.05)
    : [];
  const metaShifted = metaShiftCards.length >= 2;

  return (
    <div className="space-y-5">
      {metaShifted && (
        <div className="flex items-start gap-3 rounded-xl px-4 py-3"
          style={{ background: "rgba(245,158,11,0.1)", border: "1px solid #f59e0b" }}>
          <span className="text-lg mt-0.5">⚡</span>
          <div>
            <p className="text-[13px] font-semibold" style={{ color: "#b45309" }}>
              Meta mudou hoje
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: "#92400e" }}>
              {metaShiftCards.length} carta{metaShiftCards.length > 1 ? "s" : ""} com variação acima de 5% no win rate:{" "}
              {metaShiftCards.slice(0, 4).map(c => c.card_name).join(", ")}
              {metaShiftCards.length > 4 ? ` e mais ${metaShiftCards.length - 4}` : ""}
            </p>
          </div>
        </div>
      )}

      {loadSummary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <TrendStatCard label="Batalhas" value={summary?.total_battles.toLocaleString("pt-BR") ?? "—"} sub={rangeLabel ?? ""} icon={Swords} accent="var(--purple)" />
          <TrendStatCard label="Elixir médio (vitória)" value={summary?.avg_winner_elixir.toFixed(2) ?? "—"} sub="deck vencedor" icon={Zap} accent="#f59e0b" />
          <TrendStatCard label="Coroas por batalha" value={summary?.avg_crowns.toFixed(2) ?? "—"} sub="média do vencedor" icon={Trophy} accent="#10b981" />
          <TrendStatCard label="Taxa 3 coroas" value={summary ? pct(summary.three_crown_rate) : "—"} sub="das batalhas" icon={TrendingUp} accent="#ef4444" />
        </div>
      )}

      {loadSummary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CardHighlight label="Carta mais usada" card={summary?.most_used_card}
            sub={summary?.most_used_card ? `${summary.most_used_card.appearances.toLocaleString("pt-BR")} aparições` : ""} />
          <CardHighlight label="Maior win rate" card={summary?.best_winrate_card}
            sub={summary?.best_winrate_card ? `${pct(summary.best_winrate_card.win_rate ?? 0)} de vitória · ${summary.best_winrate_card.appearances?.toLocaleString("pt-BR")} usos` : ""} />
        </div>
      )}

      {/* Card Trending */}
      <Panel title="Tendências de Cartas" subtitle="Cartas com maior variação de win rate: hoje vs ontem">
        {loadCardTrend ? <Skeleton className="h-52 rounded-lg" /> : cardTrendData && cardTrendData.total_cards > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp size={13} style={{ color: "#10b981" }} />
                <span className="text-[12px] font-semibold" style={{ color: "#10b981" }}>Em Alta</span>
              </div>
              <div className="space-y-1.5">
                {cardTrendData.risers.map(c => (
                  <div key={c.card_id} className="flex items-center justify-between px-3 py-2 rounded-lg"
                    style={{ background: "rgba(16,185,129,0.07)" }}>
                    <span className="text-[12px] font-medium" style={{ color: "var(--text-1)" }}>{c.card_name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                        {c.wr_yesterday !== null ? pct(c.wr_yesterday) : "—"} → {c.wr_today !== null ? pct(c.wr_today) : "—"}
                      </span>
                      <span className="text-[12px] font-bold" style={{ color: "#10b981" }}>+{pct(c.wr_delta)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-3">
                <TrendingDown size={13} style={{ color: "#ef4444" }} />
                <span className="text-[12px] font-semibold" style={{ color: "#ef4444" }}>Em Queda</span>
              </div>
              <div className="space-y-1.5">
                {cardTrendData.fallers.map(c => (
                  <div key={c.card_id} className="flex items-center justify-between px-3 py-2 rounded-lg"
                    style={{ background: "rgba(239,68,68,0.07)" }}>
                    <span className="text-[12px] font-medium" style={{ color: "var(--text-1)" }}>{c.card_name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                        {c.wr_yesterday !== null ? pct(c.wr_yesterday) : "—"} → {c.wr_today !== null ? pct(c.wr_today) : "—"}
                      </span>
                      <span className="text-[12px] font-bold" style={{ color: "#ef4444" }}>{pct(c.wr_delta)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : !loadCardTrend ? (
          <div className="h-24 flex items-center justify-center text-[13px]" style={{ color: "var(--text-3)" }}>
            Sem dados de dois dias consecutivos ainda
          </div>
        ) : null}
      </Panel>

      {/* Meta Snapshot */}
      <Panel title="Snapshot do Meta" subtitle="Top 5 cartas por win rate — como o meta mudou nos últimos dias">
        {loadSnapshot ? <Skeleton className="h-40 rounded-lg" /> : snapshotData && snapshotData.days.length > 0 ? (
          <div className="space-y-4">
            {snapshotData.days.map(day => (
              <div key={day.date}>
                <p className="text-[11px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>
                  {new Date(day.date + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {day.top_cards.map((c, i) => (
                    <div key={c.card_id} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px]"
                      style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                      <span className="font-bold w-4 text-right shrink-0"
                        style={{ color: i === 0 ? "var(--gold)" : "var(--text-3)" }}>#{c.rank}</span>
                      <span className="font-medium" style={{ color: "var(--text-1)" }}>{c.card_name}</span>
                      <span className="font-semibold" style={{ color: "var(--purple)" }}>
                        {c.win_rate !== null ? pct(c.win_rate) : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : !loadSnapshot ? (
          <div className="h-20 flex items-center justify-center text-[13px]" style={{ color: "var(--text-3)" }}>
            Sem dados suficientes ainda (requer 2+ dias de coleta)
          </div>
        ) : null}
      </Panel>

      <Panel title="Evolução do Win Rate"
        subtitle={`Top 8 cartas por uso · por dia`}>
        {loadEvo ? <Skeleton className="h-64 w-full rounded-lg" /> : chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center" style={{ color: "var(--text-3)" }}>Sem dados suficientes</div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "var(--text-3)" }}
                tickFormatter={v => { const d = new Date(v); return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }); }} />
              <YAxis domain={[0.3, 0.7]} tickFormatter={v => `${(v * 100).toFixed(0)}%`}
                tick={{ fontSize: 11, fill: "var(--text-3)" }} width={40} />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12, color: "var(--text-2)", paddingTop: 12 }} />
              <ReferenceLine y={0.5} stroke="var(--border)" strokeDasharray="4 4" />
              {evolution?.series.map((s, i) => (
                <Line key={s.card_id} type="monotone" dataKey={s.card_name}
                  stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2} dot={false}
                  activeDot={{ r: 4 }} connectNulls />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Panel>

      {/* Meta Diversity */}
      <Panel title="Diversidade do Meta" subtitle="Concentração dos decks vencedores — meta fechado ou diverso?">
        {loadDiversity ? <Skeleton className="h-28 rounded-lg" /> : diversity && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Decks únicos",        value: diversity.unique_decks.toLocaleString("pt-BR"),  hint: "variações distintas" },
                { label: "Top-5 dominância",    value: `${diversity.top5_pct}%`,                         hint: "das batalhas" },
                { label: "Top-10 dominância",   value: `${diversity.top10_pct}%`,                        hint: "das batalhas" },
                { label: "Entropia (bits)",      value: String(diversity.entropy_bits),                   hint: "maior = mais diverso" },
              ].map(({ label, value, hint }) => (
                <div key={label} className="rounded-lg p-3 text-center" style={{ background: "var(--surface-2)" }}>
                  <p className="text-[20px] font-bold" style={{ color: "var(--purple)" }}>{value}</p>
                  <p className="text-[11px] mt-0.5 font-medium" style={{ color: "var(--text-2)" }}>{label}</p>
                  <p className="text-[10px]" style={{ color: "var(--text-3)" }}>{hint}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="text-[11px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>Top 10 decks mais jogados</p>
              <div className="space-y-1">
                {diversity.top_decks.map(d => (
                  <div key={d.rank} className="flex items-center gap-2">
                    <span className="w-5 text-[10px] text-right shrink-0" style={{ color: "var(--text-3)" }}>{d.rank}</span>
                    <div className="flex-1 rounded-full overflow-hidden" style={{ background: "var(--surface-2)", height: 14 }}>
                      <div style={{ width: `${Math.min(d.pct * 4, 100)}%`, background: "var(--purple)", height: "100%", opacity: 0.7, borderRadius: 4 }} />
                    </div>
                    <span className="text-[11px] w-12 text-right shrink-0" style={{ color: "var(--text-2)" }}>{d.pct}%</span>
                    <span className="text-[10px] w-20 truncate shrink-0" style={{ color: "var(--text-3)" }}
                      title={d.deck}>{d.deck.split(",").slice(0, 3).join(", ")}…</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

// ─── Aba Hipóteses ────────────────────────────────────────────────────────────

function HypothesesTab() {
  const { data: elixirData,    isLoading: loadElixir    } = useQuery({ queryKey: ["elixir-winrate"],    queryFn: trendsApi.elixirWinRate,                          staleTime: 10 * 60 * 1000 });
  const { data: metaTrophy,    isLoading: loadTrophy    } = useQuery({ queryKey: ["meta-by-trophy"],    queryFn: trendsApi.metaByTrophy,                           staleTime: 10 * 60 * 1000 });
  const { data: crownData,     isLoading: loadCrown     } = useQuery({ queryKey: ["three-crown"],       queryFn: trendsApi.threeCrown,                             staleTime: 10 * 60 * 1000 });
  const { data: volatData,     isLoading: loadVolat     } = useQuery({ queryKey: ["volatility"],        queryFn: () => trendsApi.volatility(15),                   staleTime: 10 * 60 * 1000 });
  const { data: legendaryData, isLoading: loadLegendary } = useQuery({ queryKey: ["legendary-winrate"], queryFn: () => trendsApi.legendaryWinRate("30d"),          staleTime: 10 * 60 * 1000 });
  const { data: elixirTierData,isLoading: loadElixirTier} = useQuery({ queryKey: ["elixir-by-tier"],    queryFn: () => trendsApi.elixirByTier("30d"),              staleTime: 10 * 60 * 1000 });
  const { data: elixirAdvData, isLoading: loadElixirAdv } = useQuery({ queryKey: ["elixir-advantage"],  queryFn: () => trendsApi.elixirAdvantage("30d"),           staleTime: 10 * 60 * 1000 });
  const { data: crownsData,    isLoading: loadCrowns    } = useQuery({ queryKey: ["crowns-by-trophy"],  queryFn: trendsApi.crownsByTrophy,                         staleTime: 10 * 60 * 1000 });
  const { data: activityData,  isLoading: loadActivity  } = useQuery({ queryKey: ["activity"],          queryFn: trendsApi.activity,                               staleTime: 10 * 60 * 1000 });
  const { data: heatmapData,   isLoading: loadHeatmap   } = useQuery({ queryKey: ["activity-heatmap"],  queryFn: trendsApi.activityHeatmap,                        staleTime: 10 * 60 * 1000 });
  const { data: levelAdvData,   isLoading: loadLevelAdv   } = useQuery({ queryKey: ["level-advantage"],   queryFn: () => trendsApi.levelAdvantage("30d"),  staleTime: 10 * 60 * 1000 });
  const { data: elixirEffData,  isLoading: loadElixirEff  } = useQuery({ queryKey: ["elixir-efficiency"], queryFn: trendsApi.elixirEfficiency,             staleTime: 10 * 60 * 1000 });
  const { data: fastCycleData,  isLoading: loadFastCycle  } = useQuery({ queryKey: ["fast-cycle"],        queryFn: trendsApi.fastCycle,                    staleTime: 10 * 60 * 1000 });
  const { data: metaDivData,    isLoading: loadMetaDiv    } = useQuery({ queryKey: ["meta-diversity", "30d"], queryFn: () => trendsApi.metaDiversity("30d"),   staleTime: 10 * 60 * 1000 });

  const h1Confirmed = useMemo(() => {
    if (!elixirData || elixirData.length < 3) return null;
    const low  = elixirData.filter(d => d.elixir_bin <= 3.5).reduce((a, b) => a + b.win_rate, 0) / elixirData.filter(d => d.elixir_bin <= 3.5).length;
    const high = elixirData.filter(d => d.elixir_bin >= 4.5).reduce((a, b) => a + b.win_rate, 0) / elixirData.filter(d => d.elixir_bin >= 4.5).length;
    return low > high;
  }, [elixirData]);

  const crownColors = ["#10b981", "#f59e0b", "#ef4444"];

  return (
    <div className="space-y-6">
      {/* H1 */}
      <Panel title="H1 — Elixir do Deck vs Win Rate" subtitle="Decks mais baratos vencem mais?">
        <div className="flex items-center gap-2 mb-4">
          {h1Confirmed !== null && <HypothesisBadge confirmed={h1Confirmed} />}
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            {h1Confirmed ? "Sim — decks com elixir ≤3.5 têm win rate maior." : "Relação não é linear no dataset."}
          </span>
        </div>
        {loadElixir ? <Skeleton className="h-52 rounded-lg" /> : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={elixirData} margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="elixir_bin" tickFormatter={v => `${v} ⚡`} tick={{ fontSize: 11, fill: "var(--text-3)" }} />
              <YAxis domain={[0.44, 0.56]} tickFormatter={v => `${(v * 100).toFixed(0)}%`} tick={{ fontSize: 11, fill: "var(--text-3)" }} width={40} />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4" label={{ value: "50%", position: "right", fontSize: 10, fill: "var(--text-3)" }} />
              <Bar dataKey="win_rate" name="Win Rate" radius={[4, 4, 0, 0]}>
                {elixirData?.map((d, i) => <Cell key={i} fill={d.win_rate > 0.5 ? "#10b981" : "#ef4444"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> O elixir médio ótimo gira em torno de 3.5–4.0. Decks muito pesados (≥5.5) tendem a ter win rate inferior pela lentidão de ciclo.
        </p>
      </Panel>

      {/* H3 */}
      <Panel title="H3 — Meta é Diferente por Faixa de Troféus?" subtitle="Top 8 cartas mais usadas em cada bracket">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Sim — a composição do meta muda significativamente entre Bronze e Elite.</span>
        </div>
        {loadTrophy ? <Skeleton className="h-64 rounded-lg" /> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TIER_ORDER.map((tier, ti) => {
              const cards = metaTrophy?.[tier] ?? [];
              return (
                <div key={tier}>
                  <p className="text-[12px] font-semibold mb-2" style={{ color: TIER_COLORS[ti] }}>{tier}</p>
                  <div className="space-y-1.5">
                    {cards.map((c, i) => (
                      <div key={c.card_name} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] truncate" style={{ color: "var(--text-2)" }}>{i + 1}. {c.card_name}</span>
                        <span className="text-[11px] font-semibold tabular-nums shrink-0"
                          style={{ color: c.win_rate > 0.52 ? "#10b981" : c.win_rate < 0.48 ? "#ef4444" : "var(--text-1)" }}>
                          {pct(c.win_rate)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-[11px] mt-4 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Decks de cycle dominam o Elite, enquanto cartas de push pesado predominam no tier Baixo. Análises globais de meta mascaram essa estratificação.
        </p>
      </Panel>

      {/* H5 */}
      <Panel title="H5 — Vitórias por 3 Coroas: Perfil de Decks" subtitle="Decks agressivos fazem mais knockouts?">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Sim — vitórias por 3 coroas têm elixir médio ligeiramente maior.</span>
        </div>
        {loadCrown ? <Skeleton className="h-52 rounded-lg" /> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={crownData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="crowns" tickFormatter={v => `${v} 👑`} tick={{ fontSize: 11, fill: "var(--text-3)" }} />
                <YAxis domain={[3.4, 4.1]} tickFormatter={v => (v as number).toFixed(1)} tick={{ fontSize: 11, fill: "var(--text-3)" }} width={35} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="median_elixir" name="Elixir mediano" radius={[4, 4, 0, 0]}>
                  {crownData?.map((_, i) => <Cell key={i} fill={crownColors[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="space-y-3">
              {crownData?.map((d, i) => (
                <div key={d.crowns} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "var(--surface-2)" }}>
                  <span className="text-[20px]">{"👑".repeat(d.crowns)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold" style={{ color: "var(--text-1)" }}>{d.crowns} coroa{d.crowns > 1 ? "s" : ""}</p>
                    <p className="text-[11px]" style={{ color: "var(--text-2)" }}>
                      Elixir mediano: <strong>{d.median_elixir.toFixed(2)}</strong> · {((d.n / (crownData?.reduce((a, b) => a + b.n, 0) ?? 1)) * 100).toFixed(1)}% das batalhas
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Decks com elixir ≥4.0 tendem a marcar 3 coroas com maior frequência. Cycle decks ganham por 1–2 coroas; beat-down decks fecham com 3.
        </p>
      </Panel>

      {/* H6 */}
      <Panel title="H6 — Volatilidade do Meta" subtitle="Desvio padrão do win rate semana a semana (mín. 4 semanas)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Cartas com maior volatilidade indicam possíveis patches de balanceamento.</span>
        </div>
        {loadVolat ? <Skeleton className="h-64 rounded-lg" /> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}>
                  {["#", "Carta", "Win Rate Médio", "Range Total", "Desvio Padrão", "Semanas"].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-3)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {volatData?.map((c, i) => (
                  <tr key={c.card_id} style={{ borderBottom: "1px solid var(--border)" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: "var(--text-3)" }}>{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        {c.icon_url && <img src={c.icon_url} alt={c.card_name} className="w-7 h-7 rounded object-contain" style={{ background: "var(--surface-2)" }} />}
                        <span className="text-[13px] font-medium" style={{ color: "var(--text-1)" }}>{c.card_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{ color: c.avg_wr > 0.5 ? "#10b981" : c.avg_wr < 0.48 ? "#ef4444" : "var(--text-1)" }}>{pct(c.avg_wr)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 rounded-full" style={{ width: `${Math.min(c.wr_range * 400, 80)}px`, background: "var(--purple)", opacity: 0.6 }} />
                        <span className="text-[12px] tabular-nums" style={{ color: "var(--text-2)" }}>{pct(c.wr_range)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] font-semibold tabular-nums" style={{ color: "var(--purple)" }}>±{pct(c.wr_std)}</td>
                    <td className="px-3 py-2.5 text-[12px] tabular-nums" style={{ color: "var(--text-2)" }}>{c.weeks_present}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Cartas com σ {">"} 3% sofreram oscilações relevantes — candidatos a buffs/nerfs. Cartas com σ {"<"} 1% compõem o núcleo permanente do meta.
        </p>
      </Panel>

      {/* H7 */}
      <Panel title="H7 — Cartas Lendárias Impactam o Win Rate?" subtitle="Decks com ao menos 1 lendária vs. decks sem lendária (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={
            legendaryData?.with_legendary != null && legendaryData?.without_legendary != null
              ? legendaryData.with_legendary.win_rate > legendaryData.without_legendary.win_rate
              : true
          } />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Decks com lendárias tendem a ter win rate ligeiramente superior.</span>
        </div>
        {loadLegendary ? <Skeleton className="h-52 rounded-lg" /> : legendaryData ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Com Lendária",  d: legendaryData.with_legendary,   color: "var(--purple)" },
                { label: "Sem Lendária",  d: legendaryData.without_legendary, color: "var(--text-3)" },
              ].map(({ label, d, color }) => (
                <div key={label} className="p-4 rounded-xl text-center" style={{ background: "var(--surface-2)" }}>
                  <p className="text-[22px] font-bold" style={{ color }}>{d ? `${(d.win_rate * 100).toFixed(1)}%` : "—"}</p>
                  <p className="text-[12px] mt-1" style={{ color: "var(--text-2)" }}>{label}</p>
                  <p className="text-[11px]" style={{ color: "var(--text-3)" }}>{d ? `${d.games.toLocaleString("pt-BR")} batalhas` : "sem dados"}</p>
                </div>
              ))}
            </div>
            {legendaryData.top_legendaries.length > 0 && (
              <div>
                <p className="text-[12px] font-semibold mb-2" style={{ color: "var(--text-2)" }}>Top Lendárias por Win Rate</p>
                <div className="space-y-1.5">
                  {legendaryData.top_legendaries.slice(0, 8).map((c, i) => (
                    <div key={c.card_id} className="flex items-center gap-3 px-3 py-2 rounded-lg" style={{ background: "var(--surface-2)" }}>
                      <span className="text-[11px] w-4 text-right flex-shrink-0" style={{ color: "var(--text-3)" }}>{i + 1}</span>
                      {c.icon_url && <img src={c.icon_url} alt={c.card_name} className="w-7 h-7 object-contain rounded flex-shrink-0" />}
                      <span className="flex-1 text-[13px] truncate" style={{ color: "var(--text-1)" }}>{c.card_name}</span>
                      <span className="text-[11px] flex-shrink-0" style={{ color: "var(--text-3)" }}>{c.elixir}💧</span>
                      <span className="text-[13px] font-semibold flex-shrink-0"
                        style={{ color: c.win_rate > 0.5 ? "#10b981" : c.win_rate < 0.48 ? "#ef4444" : "var(--text-1)" }}>
                        {pct(c.win_rate)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Lendárias conferem leve vantagem, mas o impacto não é determinante — estratégia e ciclo importam mais que raridade.
        </p>
      </Panel>

      {/* H8 */}
      <Panel title="H8 — Elixir Ótimo Varia por Tier de Troféus?" subtitle="Win rate por faixa de elixir em cada bracket (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Sim — o elixir ótimo diminui conforme o tier aumenta.</span>
        </div>
        {loadElixirTier ? <Skeleton className="h-64 rounded-lg" /> : elixirTierData ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="elixir_bin" type="number" tickFormatter={v => `${v}⚡`}
                tick={{ fontSize: 11, fill: "var(--text-3)" }} allowDuplicatedCategory={false} />
              <YAxis domain={[0.43, 0.57]} tickFormatter={v => `${(v * 100).toFixed(0)}%`}
                tick={{ fontSize: 11, fill: "var(--text-3)" }} width={42} />
              <Tooltip content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4" />
              {Object.entries(elixirTierData).map(([tier, buckets], i) => (
                <Line key={tier} data={buckets as any[]} dataKey="win_rate" name={tier}
                  stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2} dot={false} type="monotone" />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> No Elite, decks com 3.0–3.5 de elixir dominam. No tier Baixo, decks pesados (4.0–5.0) ainda funcionam pois adversários têm menos habilidade de punir ciclo lento.
        </p>
      </Panel>

      {/* H9 */}
      <Panel title="H9 — Vantagem de Elixir Determina a Vitória?" subtitle="Win rate por diferença de elixir médio entre os decks (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Sim — vantagem de elixir correlaciona positivamente com win rate.</span>
        </div>
        {loadElixirAdv ? <Skeleton className="h-64 rounded-lg" /> : elixirAdvData ? (
          <div className="space-y-4">
            {elixirAdvData.scenarios.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {elixirAdvData.scenarios.map(s => (
                  <div key={s.label} className="p-3 rounded-xl text-center" style={{ background: "var(--surface-2)" }}>
                    <p className="text-[13px] font-semibold" style={{ color: "var(--text-1)" }}>{s.label}</p>
                    <p className="text-[20px] font-bold mt-0.5" style={{ color: "var(--purple)" }}>{s.pct.toFixed(1)}%</p>
                    <p className="text-[10px]" style={{ color: "var(--text-3)" }}>{s.n.toLocaleString("pt-BR")} batalhas</p>
                  </div>
                ))}
              </div>
            )}
            {elixirAdvData.diff_distribution.length > 0 && (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={elixirAdvData.diff_distribution} margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="diff" tickFormatter={v => v > 0 ? `+${v}` : v} tick={{ fontSize: 11, fill: "var(--text-3)" }} />
                  <YAxis domain={[0.4, 0.6]} tickFormatter={v => `${(v * 100).toFixed(0)}%`} tick={{ fontSize: 11, fill: "var(--text-3)" }} width={40} />
                  <Tooltip content={<ChartTooltip />} />
                  <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4" />
                  <Bar dataKey="win_rate" name="Win Rate" radius={[4, 4, 0, 0]}>
                    {elixirAdvData.diff_distribution.map((d, i) => (
                      <Cell key={i} fill={d.diff > 0 ? "#10b981" : d.diff < 0 ? "#ef4444" : "#94a3b8"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Cada ponto de elixir a menos representa vantagem de ciclo. A correlação confirma que gestão de elixir é a skill mais importante no Clash Royale competitivo.
        </p>
      </Panel>

      {/* H10 — Coroas × Troféus */}
      <Panel title="H10 — Distribuição de Coroas por Faixa de Troféus" subtitle="Jogadores elite fazem mais 3-coroas?">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            A taxa de 3-coroas tende a variar por faixa de habilidade.
          </span>
        </div>
        {loadCrowns ? <Skeleton className="h-52 rounded-lg" /> : (() => {
          if (!crownsData) return null;
          const tiers = TIER_ORDER.filter(t => crownsData.some(r => r.trophy_tier === t));
          const chartData = tiers.map(tier => {
            const rows = crownsData.filter(r => r.trophy_tier === tier);
            const obj: Record<string, number | string> = { tier: tier.split(" ")[0] };
            rows.forEach(r => { obj[`c${r.crowns}`] = r.pct; });
            return obj;
          });
          return (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ top: 4, right: 16, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="tier" tick={{ fontSize: 12, fill: "var(--text-2)" }} />
                <YAxis tickFormatter={v => `${v}%`} tick={{ fontSize: 11, fill: "var(--text-3)" }} />
                <Tooltip
                  contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
                  formatter={(v, name) => [`${Number(v).toFixed(1)}%`, name === "c1" ? "1 Coroa" : name === "c2" ? "2 Coroas" : "3 Coroas"]}
                />
                <Legend formatter={v => v === "c1" ? "1 Coroa" : v === "c2" ? "2 Coroas" : "3 Coroas"} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="c1" name="c1" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                <Bar dataKey="c2" name="c2" stackId="a" fill="#f59e0b" />
                <Bar dataKey="c3" name="c3" stackId="a" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          );
        })()}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Faixas mais altas de troféus apresentam distribuição diferente de coroas — indicando diferenças de estilo de jogo entre novatos e veteranos.
        </p>
      </Panel>

      {/* H11 — Horário de Pico */}
      <Panel title="H11 — Heatmap de Atividade: Hora × Dia da Semana" subtitle="Quando o meta está mais ativo? (UTC — subtraia 3h para Brasília)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true} />
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            Volume de batalhas varia significativamente por hora e dia da semana.
          </span>
        </div>
        {loadHeatmap ? <Skeleton className="h-40 rounded-lg" /> : heatmapData && (() => {
          const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
          const cm: Record<string, { battles: number; intensity: number }> = {};
          heatmapData.forEach(c => { cm[`${c.weekday}-${c.hour}`] = c; });
          return (
            <div className="overflow-x-auto">
              {/* Hour labels */}
              <div className="flex">
                <div className="w-10 flex-shrink-0" />
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="flex-1 text-center text-[9px] pb-1 min-w-[20px]"
                    style={{ color: "var(--text-3)" }}>
                    {h % 3 === 0 ? `${h}h` : ""}
                  </div>
                ))}
              </div>
              {/* Grid rows */}
              {[1, 2, 3, 4, 5, 6, 0].map(dow => (
                <div key={dow} className="flex items-center mb-0.5">
                  <div className="w-10 flex-shrink-0 text-[10px] font-medium text-right pr-2"
                    style={{ color: "var(--text-2)" }}>
                    {DOW[dow]}
                  </div>
                  {Array.from({ length: 24 }, (_, h) => {
                    const cell = cm[`${dow}-${h}`];
                    const intensity = cell?.intensity ?? 0;
                    const bg = intensity === 0
                      ? "var(--surface-2)"
                      : `rgba(124, 58, 237, ${0.08 + intensity * 0.85})`;
                    return (
                      <div
                        key={h}
                        className="flex-1 rounded-sm min-w-[20px]"
                        style={{ height: 22, background: bg, margin: "0 1px", cursor: "default" }}
                        title={cell ? `${DOW[dow]} ${h}h UTC — ${cell.battles.toLocaleString("pt-BR")} batalhas` : undefined}
                      />
                    );
                  })}
                </div>
              ))}
              {/* Legend */}
              <div className="flex items-center gap-2 mt-3 justify-end">
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>Menos</span>
                {[0.1, 0.3, 0.5, 0.7, 0.9].map(v => (
                  <div key={v} className="w-4 h-4 rounded-sm"
                    style={{ background: `rgba(124,58,237,${0.08 + v * 0.85})` }} />
                ))}
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>Mais</span>
              </div>
            </div>
          );
        })()}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Picos de atividade indicam quando o meta é mais competitivo e os dados mais representativos. UTC-3 = horário de Brasília.
        </p>
      </Panel>

      {/* H12 — Vantagem de Nível */}
      <Panel title="H12 — Vantagem de Nível de Carta" subtitle="Quem tem cartas mais evoluídas, vence mais?">
        <div className="flex items-center gap-2 mb-4">
          {levelAdvData && (
            <HypothesisBadge confirmed={
              (levelAdvData.scenarios.find(s => s.scenario === "Venceu com cartas superiores")?.pct ?? 0) > 40
            } />
          )}
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            Comparação do nível médio das cartas do vencedor vs perdedor.
          </span>
        </div>
        {loadLevelAdv ? <Skeleton className="h-52 rounded-lg" /> : levelAdvData && (
          <div className="space-y-6">
            {/* Cenários */}
            <div className="grid grid-cols-3 gap-3">
              {levelAdvData.scenarios.map(s => (
                <div key={s.scenario} className="rounded-lg p-3 text-center"
                  style={{ background: "var(--surface-2)" }}>
                  <p className="text-[20px] font-bold" style={{ color: "var(--purple)" }}>{s.pct}%</p>
                  <p className="text-[11px] mt-1" style={{ color: "var(--text-2)" }}>{s.scenario}</p>
                  <p className="text-[10px] mt-0.5" style={{ color: "var(--text-3)" }}>{s.n.toLocaleString("pt-BR")} batalhas</p>
                </div>
              ))}
            </div>
            {/* Distribuição de diff */}
            <div>
              <p className="text-[11px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>Distribuição: nível médio do vencedor − nível médio do perdedor</p>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={levelAdvData.distribution} margin={{ top: 4, right: 16, bottom: 0, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="diff" tickFormatter={v => v > 0 ? `+${v}` : String(v)} tick={{ fontSize: 11, fill: "var(--text-3)" }} />
                  <YAxis tickFormatter={v => `${v}%`} tick={{ fontSize: 10, fill: "var(--text-3)" }} />
                  <Tooltip
                    contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
                    formatter={(v: unknown, name: unknown) => [name === "pct" ? `${Number(v)}%` : Number(v).toLocaleString("pt-BR"), name === "pct" ? "% das batalhas" : "Batalhas"]}
                    labelFormatter={v => `Diff ${v > 0 ? "+" : ""}${v} nível`}
                  />
                  <Bar dataKey="pct" name="pct" fill="var(--purple)" opacity={0.8} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Se a distribuição for assimétrica à direita (diff positivo dominante), nível alto é vantagem real — confirma que upar cartas impacta o resultado.
        </p>
      </Panel>

      {/* H14 — Eficiência de Elixir */}
      <Panel title="H14 — Eficiência de Elixir" subtitle="Quem usa menos elixir médio por carta ganha mais?">
        <div className="flex items-center gap-2 mb-4">
          {elixirEffData && (
            <HypothesisBadge confirmed={(elixirEffData.overall.avg_diff ?? 0) < 0} />
          )}
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            Elixir médio do deck vencedor vs perdedor — quem economiza mais vence mais?
          </span>
        </div>
        {loadElixirEff ? <Skeleton className="h-52 rounded-lg" /> : elixirEffData && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg p-3 text-center" style={{ background: "var(--green-light)" }}>
                <p className="text-[20px] font-bold" style={{ color: "var(--green)" }}>
                  {elixirEffData.overall.avg_winner_elixir?.toFixed(2) ?? "—"}
                </p>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-2)" }}>Elixir médio — Vencedor</p>
              </div>
              <div className="rounded-lg p-3 text-center" style={{ background: "var(--red-light)" }}>
                <p className="text-[20px] font-bold" style={{ color: "#ef4444" }}>
                  {elixirEffData.overall.avg_loser_elixir?.toFixed(2) ?? "—"}
                </p>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-2)" }}>Elixir médio — Perdedor</p>
              </div>
              <div className="rounded-lg p-3 text-center" style={{ background: "var(--surface-2)" }}>
                <p className="text-[20px] font-bold" style={{ color: "var(--purple)" }}>
                  {elixirEffData.overall.avg_diff !== null
                    ? (elixirEffData.overall.avg_diff > 0 ? "+" : "") + elixirEffData.overall.avg_diff.toFixed(3)
                    : "—"}
                </p>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-2)" }}>Diferença (W − L)</p>
              </div>
            </div>
            <div>
              <p className="text-[11px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>Por faixa de troféus</p>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={elixirEffData.by_trophy_range} margin={{ top: 4, right: 16, bottom: 0, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="trophy_range" tick={{ fontSize: 11, fill: "var(--text-3)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-3)" }} domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
                    formatter={(v: unknown) => [Number(v).toFixed(2), ""]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="avg_winner_elixir" name="Vencedor" fill="#10b981" opacity={0.85} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="avg_loser_elixir"  name="Perdedor" fill="#ef4444" opacity={0.85} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Diff negativo (W−L {"<"} 0) = vencedores usam MENOS elixir — eficiência supera força bruta.
        </p>
      </Panel>

      {/* H15 — Ciclo Rápido */}
      <Panel title="H15 — Ciclo Rápido Domina?" subtitle="Decks de ciclo rápido têm proporção maior de vitórias?">
        <div className="flex items-center gap-2 mb-4">
          {fastCycleData && fastCycleData.buckets.length > 0 && (() => {
            const top = [...fastCycleData.buckets].sort((a, b) => b.win_rate - a.win_rate)[0];
            return <HypothesisBadge confirmed={(top?.avg_elixir ?? 99) < 3.5} />;
          })()}
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            Proporção de vitórias por arquétipo de elixir. Maior % = arquétipo dominante.
          </span>
        </div>
        {loadFastCycle ? <Skeleton className="h-40 rounded-lg" /> : fastCycleData && (
          <div className="space-y-3">
            {(() => {
              const maxRate = Math.max(...fastCycleData.buckets.map(x => x.win_rate));
              const colors = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"];
              return fastCycleData.buckets.map((b, i) => (
                <div key={b.elixir_bucket} className="flex items-center gap-3">
                  <span className="text-[12px] w-44 shrink-0 font-medium" style={{ color: "var(--text-1)" }}>{b.elixir_bucket}</span>
                  <div className="flex-1 rounded-full overflow-hidden" style={{ background: "var(--surface-2)", height: 16 }}>
                    <div style={{
                      height: "100%",
                      width: `${(b.win_rate / maxRate) * 100}%`,
                      background: colors[i % colors.length],
                      transition: "width 0.4s ease",
                      borderRadius: 999,
                    }} />
                  </div>
                  <span className="text-[12px] font-bold w-12 text-right shrink-0" style={{ color: "var(--text-1)" }}>
                    {pct(b.win_rate)}
                  </span>
                </div>
              ));
            })()}
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> {fastCycleData?.insight ?? "Carregando..."} Confirmada se ciclo rápido (&lt;3.5 elixir) lidera.
        </p>
      </Panel>

      {/* H13 — Diversidade do Meta */}
      <Panel title="H13 — Meta Fechado ou Diverso?" subtitle="Poucos decks dominam ou o meta é aberto? (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          {metaDivData && (
            <HypothesisBadge confirmed={metaDivData.top5_pct < 50} />
          )}
          <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
            Confirmada (meta diverso) se top-5 decks concentram menos de 50% das vitórias.
          </span>
        </div>
        {loadMetaDiv ? <Skeleton className="h-40 rounded-lg" /> : metaDivData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Decks únicos",      value: metaDivData.unique_decks.toLocaleString("pt-BR"), hint: "variações distintas" },
                { label: "Top-5 dominância",  value: `${metaDivData.top5_pct}%`,                       hint: "das batalhas" },
                { label: "Top-10 dominância", value: `${metaDivData.top10_pct}%`,                      hint: "das batalhas" },
                { label: "Entropia (bits)",   value: String(metaDivData.entropy_bits),                  hint: "maior = mais diverso" },
              ].map(({ label, value, hint }) => (
                <div key={label} className="rounded-lg p-3 text-center" style={{ background: "var(--surface-2)" }}>
                  <p className="text-[20px] font-bold" style={{ color: "var(--purple)" }}>{value}</p>
                  <p className="text-[11px] mt-0.5 font-medium" style={{ color: "var(--text-2)" }}>{label}</p>
                  <p className="text-[10px]" style={{ color: "var(--text-3)" }}>{hint}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="text-[11px] font-semibold mb-2" style={{ color: "var(--text-3)" }}>Top 10 decks mais jogados</p>
              <div className="space-y-1">
                {metaDivData.top_decks.map(d => (
                  <div key={d.rank} className="flex items-center gap-2">
                    <span className="w-5 text-[10px] text-right shrink-0" style={{ color: "var(--text-3)" }}>{d.rank}</span>
                    <div className="flex-1 rounded-full overflow-hidden" style={{ background: "var(--surface-2)", height: 14 }}>
                      <div style={{ width: `${Math.round(d.pct)}%`, background: "var(--purple)", height: "100%", opacity: 0.7 }} />
                    </div>
                    <span className="text-[11px] w-10 text-right shrink-0 font-medium" style={{ color: "var(--text-2)" }}>{d.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }}>
          <strong>Insight:</strong> Entropia alta ({">"} 8 bits) + top-5 abaixo de 50% = meta saudável e diversificado. Valores baixos indicam meta "fechado" com poucos decks OP.
        </p>
      </Panel>
    </div>
  );
}

// ─── Aba Cartas ───────────────────────────────────────────────────────────────

function CardsTab({ window }: { window: Window }) {
  const [sortCol, setSortCol] = useState<SortCol>("win_rate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [minGames, setMinGames] = useState(100);

  const { data: cards, isLoading: loadCards } = useQuery({
    queryKey: ["trends-cards", window, minGames],
    queryFn: () => trendsApi.cards({ window, limit: 121, sort_by: "appearances", min_games: minGames }),
    staleTime: 3 * 60 * 1000,
  });

  const sorted = useMemo<TrendCard[]>(() => {
    if (!cards) return [];
    return [...cards].sort((a, b) => {
      const va = a[sortCol] as number, vb = b[sortCol] as number;
      return sortDir === "desc" ? vb - va : va - vb;
    });
  }, [cards, sortCol, sortDir]);

  function handleSort(col: SortCol) {
    if (col === sortCol) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortCol(col); setSortDir("desc"); }
  }

  function SortTh({ col, label }: { col: SortCol; label: string }) {
    const active = sortCol === col;
    return (
      <th className="px-3 py-2.5 text-left cursor-pointer select-none whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: active ? "var(--purple)" : "var(--text-3)" }} onClick={() => handleSort(col)}>
        <span className="flex items-center gap-1">
          {label}
          {active ? (sortDir === "desc" ? <ChevronDown size={12} /> : <ChevronUp size={12} />) : <ChevronDown size={12} style={{ opacity: 0.3 }} />}
        </span>
      </th>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderBottom: "1px solid var(--border)" }}>
        <div>
          <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-1)" }}>Performance por Carta</h2>
          <p className="text-[12px]" style={{ color: "var(--text-2)" }}>{sorted.length} cartas · mín. {minGames} aparições</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[12px]" style={{ color: "var(--text-2)" }}>Mín. usos:</label>
          <select value={minGames} onChange={e => setMinGames(Number(e.target.value))}
            className="text-[12px] rounded-lg px-2.5 py-1.5 outline-none"
            style={{ border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text-1)" }}>
            {[50, 100, 200, 500, 1000].map(v => <option key={v} value={v}>{v.toLocaleString("pt-BR")}</option>)}
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        {loadCards ? (
          <div className="p-5 space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider w-8" style={{ color: "var(--text-3)" }}>#</th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-3)" }}>Carta</th>
                <SortTh col="win_rate" label="Win Rate" />
                <SortTh col="usage_rate" label="Uso" />
                <SortTh col="appearances" label="Aparições" />
                <SortTh col="elixir" label="Elixir" />
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-3)" }}>Raridade</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((card, i) => {
                const wr = card.win_rate;
                const wrColor = wr >= 0.55 ? "var(--green)" : wr <= 0.45 ? "var(--red)" : "var(--text-1)";
                return (
                  <tr key={card.card_id} style={{ borderBottom: "1px solid var(--border)" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: "var(--text-3)" }}>{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {card.icon_url
                          ? <img src={card.icon_url} alt={card.card_name} className="w-8 h-8 rounded-md object-contain" style={{ background: "var(--surface-2)" }} />
                          : <div className="w-8 h-8 rounded-md" style={{ background: "var(--surface-2)" }} />}
                        <span className="text-[13px] font-medium" style={{ color: "var(--text-1)" }}>{card.card_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold tabular-nums" style={{ color: wrColor }}>{pct(wr)}</span>
                        {wr >= 0.55 && <TrendingUp size={12} style={{ color: "var(--green)" }} />}
                        {wr <= 0.45 && <TrendingDown size={12} style={{ color: "var(--red)" }} />}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>{pct(card.usage_rate)}</td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{ color: "var(--text-2)" }}>{card.appearances.toLocaleString("pt-BR")}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <Zap size={11} style={{ color: "#f59e0b" }} />
                        <span className="text-[13px] font-medium tabular-nums" style={{ color: "var(--text-2)" }}>{card.elixir}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="text-[11px] font-medium border-0 px-2 py-0.5"
                        style={{ background: "var(--surface-2)", color: RARITY_COLOR[card.rarity] || "var(--text-3)" }}>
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
  );
}

// ─── Archetypes Tab ───────────────────────────────────────────────────────────

const ARCH_COLOR: Record<string, string> = {
  Beatdown: "#ef4444",
  Ciclo:    "#3b82f6",
  Controle: "#10b981",
};
const ARCH_EMOJI: Record<string, string> = {
  Beatdown: "⚔️",
  Ciclo:    "⚡",
  Controle: "🛡️",
};
const ARCH_DESC: Record<string, string> = {
  Beatdown: "Elixir alto (>3.8) — tanques e pushes pesados",
  Ciclo:    "Elixir baixo (<3.0) — ciclo rápido e pressão constante",
  Controle: "Elixir médio (3.0–3.8) — controle e valor de cartas",
};

function ArchetypesTab({ window: w }: { window: Window }) {
  const { data, isLoading } = useQuery({
    queryKey: ["archetypes", w],
    queryFn:  () => trendsApi.archetypes(w),
    staleTime: 5 * 60 * 1000,
  });
  const { data: compareData } = useQuery({
    queryKey: ["archetype-compare", w],
    queryFn:  () => trendsApi.archetypeCompare(w),
    staleTime: 5 * 60 * 1000,
  });

  const archetypes = ["Beatdown", "Ciclo", "Controle"];

  if (isLoading) return (
    <div className="space-y-4">
      {[1, 2, 3].map(i => <div key={i} className="card h-24 animate-pulse" style={{ background: "var(--surface-2)" }} />)}
    </div>
  );
  if (!data) return null;

  const distMap = Object.fromEntries(data.distribution.map(d => [d.archetype, d]));
  const matchupMap = Object.fromEntries(
    data.matchups.map(m => [`${m.attacker}__${m.defender}`, m])
  );

  const barData = data.distribution.map(d => ({
    archetype: d.archetype,
    usage: d.pct,
    winRate: +(d.win_rate * 100).toFixed(1),
  }));

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {archetypes.map(arch => {
          const d = distMap[arch];
          if (!d) return null;
          const wr = d.win_rate * 100;
          const wrColor = wr >= 51 ? "var(--green)" : wr <= 49 ? "var(--red)" : "var(--text-1)";
          return (
            <div key={arch} className="card-sm" style={{ borderLeft: `3px solid ${ARCH_COLOR[arch]}` }}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[13px] font-semibold" style={{ color: ARCH_COLOR[arch] }}>
                  {ARCH_EMOJI[arch]} {arch}
                </span>
                <span className="text-[11px] font-bold tabular-nums" style={{ color: wrColor }}>
                  {wr.toFixed(1)}% WR
                </span>
              </div>
              <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--text-1)" }}>
                {d.pct.toFixed(1)}%
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>
                {ARCH_DESC[arch]}
              </p>
              <p className="text-[11px] mt-1 tabular-nums" style={{ color: "var(--text-2)" }}>
                {d.games.toLocaleString("pt-BR")} jogos analisados
              </p>
            </div>
          );
        })}
      </div>

      {/* Distribution bar chart */}
      <div className="card">
        <p className="text-[13px] font-semibold mb-4" style={{ color: "var(--text-1)" }}>
          Distribuição e Win Rate por Arquétipo
        </p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={barData} margin={{ top: 4, right: 16, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="archetype" tick={{ fontSize: 12, fill: "var(--text-2)" }} />
            <YAxis tick={{ fontSize: 11, fill: "var(--text-3)" }} unit="%" domain={[0, 'auto']} />
            <Tooltip
              contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
              formatter={(val, name) => [
                `${Number(val).toFixed(1)}%`,
                name === "usage" ? "Uso" : "Win Rate",
              ]}
            />
            <Legend formatter={(v) => v === "usage" ? "Uso (%)" : "Win Rate (%)"} wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="usage" name="usage" radius={[4, 4, 0, 0]}>
              {barData.map(d => (
                <Cell key={d.archetype} fill={ARCH_COLOR[d.archetype]} opacity={0.8} />
              ))}
            </Bar>
            <Bar dataKey="winRate" name="winRate" radius={[4, 4, 0, 0]}>
              {barData.map(d => (
                <Cell key={d.archetype} fill={ARCH_COLOR[d.archetype]} opacity={0.45} />
              ))}
            </Bar>
            <ReferenceLine y={50} stroke="var(--text-3)" strokeDasharray="4 4" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Matchup matrix */}
      <div className="card">
        <p className="text-[13px] font-semibold mb-1" style={{ color: "var(--text-1)" }}>
          Matchups entre Arquétipos
        </p>
        <p className="text-[11px] mb-4" style={{ color: "var(--text-3)" }}>
          Win rate do arquétipo da linha contra o arquétipo da coluna
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center">
            <thead>
              <tr>
                <th className="px-3 py-2 text-left text-[12px]" style={{ color: "var(--text-3)" }}>vs</th>
                {archetypes.map(def => (
                  <th key={def} className="px-4 py-2 text-[12px] font-semibold" style={{ color: ARCH_COLOR[def] }}>
                    {ARCH_EMOJI[def]} {def}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {archetypes.map(att => (
                <tr key={att} style={{ borderTop: "1px solid var(--border)" }}>
                  <td className="px-3 py-3 text-[12px] font-semibold text-left" style={{ color: ARCH_COLOR[att] }}>
                    {ARCH_EMOJI[att]} {att}
                  </td>
                  {archetypes.map(def => {
                    if (att === def) {
                      return (
                        <td key={def} className="px-4 py-3 text-[13px]" style={{ color: "var(--text-3)" }}>
                          —
                        </td>
                      );
                    }
                    const m = matchupMap[`${att}__${def}`];
                    const wr = m?.win_rate;
                    const wrPct = wr != null ? wr * 100 : null;
                    const color = wrPct == null ? "var(--text-3)"
                      : wrPct >= 53 ? "var(--green)"
                      : wrPct <= 47 ? "var(--red)"
                      : "var(--text-1)";
                    return (
                      <td key={def} className="px-4 py-3" style={{ color }}>
                        <span className="text-[14px] font-bold tabular-nums">
                          {wrPct != null ? `${wrPct.toFixed(1)}%` : "—"}
                        </span>
                        {m?.n != null && m.n > 0 && (
                          <p className="text-[10px]" style={{ color: "var(--text-3)" }}>
                            n={m.n.toLocaleString("pt-BR")}
                          </p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] mt-3" style={{ color: "var(--text-3)" }}>
          <strong>Insight:</strong> Classificação baseada em elixir médio do deck. Ciclo &lt; 3.0 elixir, Controle 3.0–3.8, Beatdown &gt; 3.8.
        </p>
      </div>

      {/* Compare por faixa de troféus */}
      {compareData && compareData.ranges.length > 0 && (() => {
        const compareBarData = compareData.ranges.map(r => {
          const obj: Record<string, number | string> = { range: r.range };
          r.archetypes.forEach(a => { obj[a.archetype] = +(a.win_rate * 100).toFixed(1); });
          return obj;
        });
        const archs = ["Beatdown", "Ciclo", "Controle"] as const;
        return (
          <div className="card">
            <p className="text-[13px] font-semibold mb-1" style={{ color: "var(--text-1)" }}>
              Win Rate por Arquétipo × Faixa de Troféus
            </p>
            <p className="text-[11px] mb-4" style={{ color: "var(--text-3)" }}>
              Como cada estilo de jogo performa em diferentes faixas de troféus
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={compareBarData} margin={{ top: 4, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 11, fill: "var(--text-2)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-3)" }} unit="%" domain={[44, 56]} />
                <Tooltip
                  contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }}
                  formatter={(val) => [`${Number(val).toFixed(1)}%`, ""]}
                />
                <Legend formatter={(v) => `${ARCH_EMOJI[v as keyof typeof ARCH_EMOJI] ?? ""} ${v}`} wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={50} stroke="var(--text-3)" strokeDasharray="4 4" />
                {archs.map(arch => (
                  <Bar key={arch} dataKey={arch} fill={ARCH_COLOR[arch]} radius={[3, 3, 0, 0]} opacity={0.85} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Página Principal ─────────────────────────────────────────────────────────

export function EstatisticasPage() {
  const [window, setWindow] = useState<Window>("7d");
  const [tab, setTab] = useState<Tab>("stats");

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "stats",      label: "Estatísticas", icon: TrendingUp   },
    { id: "overview",   label: "Visão Geral",  icon: BarChart2    },
    { id: "hypotheses", label: "Hipóteses",    icon: FlaskConical },
    { id: "cards",      label: "Cartas",       icon: Activity     },
    { id: "archetypes", label: "Arquétipos",   icon: Layers       },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <PageHeader
          title="Estatísticas"
          description="Gráficos globais, tendências do meta, hipóteses testadas e performance por carta."
        />
        {tab !== "stats" && tab !== "hypotheses" && (
          <WindowPicker value={window} onChange={setWindow} />
        )}

      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl overflow-x-auto" style={{ background: "var(--surface-2)", width: "fit-content" }}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium transition-all whitespace-nowrap"
            style={tab === id
              ? { background: "#fff", color: "var(--purple)", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }
              : { color: "var(--text-2)" }}>
            <Icon size={14} strokeWidth={2} />
            {label}
          </button>
        ))}
      </div>

      {tab === "stats"      && <EstatisticasTab />}
      {tab === "overview"   && <OverviewTab window={window} />}
      {tab === "hypotheses" && <HypothesesTab />}
      {tab === "cards"      && <CardsTab window={window} />}
      {tab === "archetypes" && <ArchetypesTab window={window} />}
    </div>
  );
}
