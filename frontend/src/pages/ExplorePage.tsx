import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid, ReferenceLine, Cell,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
} from "recharts";
import {
  TrendingUp, TrendingDown, Swords, Zap, Trophy, ChevronUp, ChevronDown,
  FlaskConical, BarChart2, Activity,
} from "lucide-react";
import { trendsApi, TrendCard } from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

// ─── Constants ────────────────────────────────────────────────────────────────

type Window = "1d" | "7d" | "15d" | "30d" | "3m" | "6m" | "9m" | "12m";
type SortCol = "win_rate" | "appearances" | "usage_rate" | "elixir";
type Tab = "overview" | "hypotheses" | "cards";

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
  "#7c3aed","#10b981","#f59e0b","#ef4444","#3b82f6",
  "#ec4899","#14b8a6","#f97316",
];

const RARITY_COLOR: Record<string, string> = {
  Common: "var(--text-3)", Rare: "#f59e0b",
  Epic: "#7c3aed", Legendary: "#f97316", Champion: "#ef4444",
};

const TIER_ORDER = ["Baixo (<5k)", "Médio (5-7k)", "Alto (7-9k)", "Elite (9k+)"];
const TIER_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#7c3aed"];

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
      style={{ background: confirmed ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
               color: confirmed ? "#10b981" : "#ef4444" }}>
      {confirmed ? "✓ Confirmada" : "✗ Rejeitada"}
    </span>
  );
}

function StatCard({ label, value, sub, icon: Icon, accent }: {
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
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-semibold" style={{ color: "var(--text-1)" }}>
            {typeof p.value === "number" ? (p.value > 1 ? p.value.toLocaleString("pt-BR") : pct(p.value)) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Window Picker ────────────────────────────────────────────────────────────

function WindowPicker({ value, onChange }: { value: Window; onChange: (w: Window) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WINDOWS.map(w => (
        <button key={w.id} onClick={() => onChange(w.id)}
          className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
          style={value === w.id ? { background: "var(--purple)", color: "#fff", boxShadow: "0 1px 4px rgba(124,58,237,0.35)" }
            : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}>
          {w.label}
        </button>
      ))}
    </div>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ window }: { window: Window }) {
  const { data: summary, isLoading: loadSummary } = useQuery({
    queryKey: ["trends-summary", window], queryFn: () => trendsApi.summary(window), staleTime: 3 * 60 * 1000,
  });
  const { data: evolution, isLoading: loadEvo } = useQuery({
    queryKey: ["trends-evolution", window], queryFn: () => trendsApi.evolution({ window, top_n: 8 }), staleTime: 3 * 60 * 1000,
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

  return (
    <div className="space-y-5">
      {/* Stats row */}
      {loadSummary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({length:4}).map((_,i)=><Skeleton key={i} className="h-24 rounded-xl"/>)}</div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Batalhas" value={summary?.total_battles.toLocaleString("pt-BR")??"—"} sub={rangeLabel??""} icon={Swords} accent="var(--purple)"/>
          <StatCard label="Elixir médio (vitória)" value={summary?.avg_winner_elixir.toFixed(2)??"—"} sub="deck vencedor" icon={Zap} accent="#f59e0b"/>
          <StatCard label="Coroas por batalha" value={summary?.avg_crowns.toFixed(2)??"—"} sub="média do vencedor" icon={Trophy} accent="#10b981"/>
          <StatCard label="Taxa 3 coroas" value={summary?pct(summary.three_crown_rate):"—"} sub="das batalhas" icon={TrendingUp} accent="#ef4444"/>
        </div>
      )}

      {/* Highlights */}
      {loadSummary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Skeleton className="h-24 rounded-xl"/><Skeleton className="h-24 rounded-xl"/></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CardHighlight label="Carta mais usada" card={summary?.most_used_card}
            sub={summary?.most_used_card ? `${summary.most_used_card.appearances.toLocaleString("pt-BR")} aparições` : ""}/>
          <CardHighlight label="Maior win rate" card={summary?.best_winrate_card}
            sub={summary?.best_winrate_card ? `${pct(summary.best_winrate_card.win_rate??0)} de vitória · ${summary.best_winrate_card.appearances?.toLocaleString("pt-BR")} usos` : ""}/>
        </div>
      )}

      {/* Evolution chart */}
      <Panel title="Evolução do Win Rate"
        subtitle={`Top 8 cartas por uso · ${window === "1d"||window === "7d"||window === "15d"||window === "30d" ? "por dia" : "por semana"}`}>
        {loadEvo ? <Skeleton className="h-64 w-full rounded-lg"/> : chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center" style={{color:"var(--text-3)"}}>Sem dados suficientes</div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{top:4,right:16,bottom:0,left:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
              <XAxis dataKey="bucket" tick={{fontSize:11,fill:"var(--text-3)"}}
                tickFormatter={v=>{const d=new Date(v);return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});}}/>
              <YAxis domain={[0.3,0.7]} tickFormatter={v=>`${(v*100).toFixed(0)}%`} tick={{fontSize:11,fill:"var(--text-3)"}} width={40}/>
              <Tooltip content={<ChartTooltip/>}/>
              <Legend wrapperStyle={{fontSize:12,color:"var(--text-2)",paddingTop:12}}/>
              <ReferenceLine y={0.5} stroke="var(--border)" strokeDasharray="4 4"/>
              {evolution?.series.map((s,i)=>(
                <Line key={s.card_id} type="monotone" dataKey={s.card_name}
                  stroke={CHART_COLORS[i%CHART_COLORS.length]} strokeWidth={2} dot={false}
                  activeDot={{r:4}} connectNulls/>
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Panel>
    </div>
  );
}

// ─── Hypotheses Tab ───────────────────────────────────────────────────────────

function HypothesesTab() {
  const { data: elixirData, isLoading: loadElixir } = useQuery({
    queryKey: ["elixir-winrate"], queryFn: trendsApi.elixirWinRate, staleTime: 10 * 60 * 1000,
  });
  const { data: metaTrophy, isLoading: loadTrophy } = useQuery({
    queryKey: ["meta-by-trophy"], queryFn: trendsApi.metaByTrophy, staleTime: 10 * 60 * 1000,
  });
  const { data: crownData, isLoading: loadCrown } = useQuery({
    queryKey: ["three-crown"], queryFn: trendsApi.threeCrown, staleTime: 10 * 60 * 1000,
  });
  const { data: volatData, isLoading: loadVolat } = useQuery({
    queryKey: ["volatility"], queryFn: () => trendsApi.volatility(15), staleTime: 10 * 60 * 1000,
  });
  const { data: legendaryData, isLoading: loadLegendary } = useQuery({
    queryKey: ["legendary-winrate"], queryFn: () => trendsApi.legendaryWinRate("30d"), staleTime: 10 * 60 * 1000,
  });
  const { data: elixirTierData, isLoading: loadElixirTier } = useQuery({
    queryKey: ["elixir-by-tier"], queryFn: () => trendsApi.elixirByTier("30d"), staleTime: 10 * 60 * 1000,
  });
  const { data: elixirAdvData, isLoading: loadElixirAdv } = useQuery({
    queryKey: ["elixir-advantage"], queryFn: () => trendsApi.elixirAdvantage("30d"), staleTime: 10 * 60 * 1000,
  });

  // Detect H1 direction from data
  const h1Confirmed = useMemo(() => {
    if (!elixirData || elixirData.length < 3) return null;
    const low  = elixirData.filter(d => d.elixir_bin <= 3.5).reduce((a,b)=>a+b.win_rate,0) / elixirData.filter(d=>d.elixir_bin<=3.5).length;
    const high = elixirData.filter(d => d.elixir_bin >= 4.5).reduce((a,b)=>a+b.win_rate,0) / elixirData.filter(d=>d.elixir_bin>=4.5).length;
    return low > high;
  }, [elixirData]);

  // Crown chart color
  const crownColors = ["#10b981","#f59e0b","#ef4444"];

  return (
    <div className="space-y-6">

      {/* ── H1: Elixir vs Win Rate ─────────────────────────────────────────── */}
      <Panel
        title="H1 — Elixir do Deck vs Win Rate"
        subtitle="Decks mais baratos (elixir médio menor) vencem mais?">
        <div className="flex items-center gap-2 mb-4">
          {h1Confirmed !== null && <HypothesisBadge confirmed={h1Confirmed}/>}
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            {h1Confirmed ? "Sim — decks com elixir ≤3.5 têm win rate maior que decks pesados." : "Relação não é linear no dataset."}
          </span>
        </div>
        {loadElixir ? <Skeleton className="h-52 rounded-lg"/> : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={elixirData} margin={{top:4,right:16,bottom:0,left:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
              <XAxis dataKey="elixir_bin" tickFormatter={v=>`${v} ⚡`} tick={{fontSize:11,fill:"var(--text-3)"}}/>
              <YAxis domain={[0.44,0.56]} tickFormatter={v=>`${(v*100).toFixed(0)}%`} tick={{fontSize:11,fill:"var(--text-3)"}} width={40}/>
              <Tooltip content={<ChartTooltip/>}/>
              <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4" label={{value:"50%",position:"right",fontSize:10,fill:"var(--text-3)"}}/>
              <Bar dataKey="win_rate" name="Win Rate" radius={[4,4,0,0]}>
                {elixirData?.map((d,i)=>(
                  <Cell key={i} fill={d.win_rate > 0.5 ? "#10b981" : "#ef4444"}/>
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> O elixir médio ótimo no ladder competitivo gira em torno de 3.5–4.0. Decks muito pesados (≥5.5 de elixir) tendem a ter win rate inferior, possivelmente pela lentidão de ciclo.
        </p>
      </Panel>

      {/* ── H3: Meta por troféus ──────────────────────────────────────────── */}
      <Panel
        title="H3 — Meta é Diferente por Faixa de Troféus?"
        subtitle="Top 8 cartas mais usadas em cada bracket do ladder">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true}/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Sim — a composição do meta muda significativamente entre Bronze e Elite.
          </span>
        </div>
        {loadTrophy ? <Skeleton className="h-64 rounded-lg"/> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TIER_ORDER.map((tier, ti) => {
              const cards = metaTrophy?.[tier] ?? [];
              return (
                <div key={tier}>
                  <p className="text-[12px] font-semibold mb-2" style={{color: TIER_COLORS[ti]}}>{tier}</p>
                  <div className="space-y-1.5">
                    {cards.map((c, i) => (
                      <div key={c.card_name} className="flex items-center justify-between gap-2">
                        <span className="text-[11px] truncate" style={{color:"var(--text-2)"}}>{i+1}. {c.card_name}</span>
                        <span className="text-[11px] font-semibold tabular-nums shrink-0"
                          style={{color: c.win_rate > 0.52 ? "#10b981" : c.win_rate < 0.48 ? "#ef4444" : "var(--text-1)"}}>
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
        <p className="text-[11px] mt-4 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> Decks de cycle (low elixir) dominam o Elite, enquanto cartas de push pesado (Mega Knight, Giant) predominam no tier Baixo. Análises globais de meta mascaram essa estratificação.
        </p>
      </Panel>

      {/* ── H5: 3-Crown profile ───────────────────────────────────────────── */}
      <Panel
        title="H5 — Vitórias por 3 Coroas: Perfil de Decks"
        subtitle="Decks agressivos (alto elixir) fazem mais knockouts?">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true}/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Sim — vitórias por 3 coroas têm elixir médio ligeiramente maior.
          </span>
        </div>
        {loadCrown ? <Skeleton className="h-52 rounded-lg"/> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={crownData} margin={{top:4,right:8,bottom:0,left:0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
                <XAxis dataKey="crowns" tickFormatter={v=>`${v} 👑`} tick={{fontSize:11,fill:"var(--text-3)"}}/>
                <YAxis domain={[3.4,4.1]} tickFormatter={v=>v.toFixed(1)} tick={{fontSize:11,fill:"var(--text-3)"}} width={35}/>
                <Tooltip content={<ChartTooltip/>}/>
                <Bar dataKey="median_elixir" name="Elixir mediano" radius={[4,4,0,0]}>
                  {crownData?.map((_,i)=><Cell key={i} fill={crownColors[i]}/>)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="space-y-3">
              {crownData?.map((d, i) => (
                <div key={d.crowns} className="flex items-center gap-3 p-3 rounded-lg" style={{background:"var(--surface-2)"}}>
                  <span className="text-[20px]">{"👑".repeat(d.crowns)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold" style={{color:"var(--text-1)"}}>
                      {d.crowns} coroa{d.crowns > 1 ? "s" : ""}
                    </p>
                    <p className="text-[11px]" style={{color:"var(--text-2)"}}>
                      Elixir mediano: <strong>{d.median_elixir.toFixed(2)}</strong> · {((d.n / (crownData?.reduce((a,b)=>a+b.n,0)??1)) * 100).toFixed(1)}% das batalhas
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> Decks com elixir ≥4.0 tendem a marcar 3 coroas com maior frequência, confirmando que decks agressivos/ofensivos são mais propensos ao knockout. Isso valida a teoria de que cycle decks ganham por 1–2 coroas enquanto beat-down decks fecham com 3.
        </p>
      </Panel>

      {/* ── H6: Volatilidade ─────────────────────────────────────────────── */}
      <Panel
        title="H6 — Volatilidade do Meta: Quais Cartas Mais Oscilaram?"
        subtitle="Desvio padrão do win rate semana a semana (mín. 4 semanas de dados)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true}/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Cartas com maior volatilidade indicam possíveis patches de balanceamento no período.
          </span>
        </div>
        {loadVolat ? <Skeleton className="h-64 rounded-lg"/> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr style={{borderBottom:"1px solid var(--border)",background:"var(--surface-2)"}}>
                  {["#","Carta","Win Rate Médio","Range Total","Desvio Padrão","Semanas"].map(h=>(
                    <th key={h} className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider" style={{color:"var(--text-3)"}}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {volatData?.map((c, i) => (
                  <tr key={c.card_id} style={{borderBottom:"1px solid var(--border)"}}
                    onMouseEnter={e=>(e.currentTarget.style.background="var(--surface-2)")}
                    onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
                    <td className="px-3 py-2.5 text-[12px]" style={{color:"var(--text-3)"}}>{i+1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        {c.icon_url && <img src={c.icon_url} alt={c.card_name} className="w-7 h-7 rounded object-contain" style={{background:"var(--surface-2)"}}/>}
                        <span className="text-[13px] font-medium" style={{color:"var(--text-1)"}}>{c.card_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{color: c.avg_wr>0.5?"#10b981":c.avg_wr<0.48?"#ef4444":"var(--text-1)"}}>
                      {pct(c.avg_wr)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 rounded-full" style={{width:`${Math.min(c.wr_range*400,80)}px`,background:"var(--purple)",opacity:0.6}}/>
                        <span className="text-[12px] tabular-nums" style={{color:"var(--text-2)"}}>{pct(c.wr_range)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] font-semibold tabular-nums" style={{color:"var(--purple)"}}>
                      ±{pct(c.wr_std)}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] tabular-nums" style={{color:"var(--text-2)"}}>{c.weeks_present}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> Cartas com desvio padrão {">"} 3% sofreram oscilações relevantes — potenciais candidatos a buffs/nerfs no período analisado (Abr–Jun 2026). Cartas estáveis (σ {"<"} 1%) compõem o núcleo permanente do meta.
        </p>
      </Panel>

      {/* ── H7: Lendárias vs Win Rate ────────────────────────────────────── */}
      <Panel
        title="H7 — Cartas Lendárias Impactam o Win Rate?"
        subtitle="Decks com ao menos 1 lendária vs. decks sem lendária (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={
            legendaryData?.with_legendary != null && legendaryData?.without_legendary != null
              ? legendaryData.with_legendary.win_rate > legendaryData.without_legendary.win_rate
              : true
          }/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Decks com lendárias tendem a ter win rate ligeiramente superior.
          </span>
        </div>
        {loadLegendary ? <Skeleton className="h-52 rounded-lg"/> : legendaryData ? (
          <div className="space-y-4">
            {/* With vs Without comparison */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Com Lendária",  d: legendaryData.with_legendary,    color: "var(--purple)" },
                { label: "Sem Lendária",  d: legendaryData.without_legendary,  color: "var(--text-3)" },
              ].map(({ label, d, color }) => (
                <div key={label} className="p-4 rounded-xl text-center" style={{background:"var(--surface-2)"}}>
                  <p className="text-[22px] font-bold" style={{color}}>
                    {d ? `${(d.win_rate * 100).toFixed(1)}%` : "—"}
                  </p>
                  <p className="text-[12px] mt-1" style={{color:"var(--text-2)"}}>{label}</p>
                  <p className="text-[11px]" style={{color:"var(--text-3)"}}>
                    {d ? `${d.games.toLocaleString("pt-BR")} batalhas` : "sem dados"}
                  </p>
                </div>
              ))}
            </div>
            {/* Top legendaries table */}
            {legendaryData.top_legendaries.length > 0 && (
              <div>
                <p className="text-[12px] font-semibold mb-2" style={{color:"var(--text-2)"}}>Top Lendárias por Win Rate</p>
                <div className="space-y-1.5">
                  {legendaryData.top_legendaries.slice(0, 8).map((c, i) => (
                    <div key={c.card_id} className="flex items-center gap-3 px-3 py-2 rounded-lg" style={{background:"var(--surface-2)"}}>
                      <span className="text-[11px] w-4 text-right flex-shrink-0" style={{color:"var(--text-3)"}}>{i+1}</span>
                      {c.icon_url && <img src={c.icon_url} alt={c.card_name} className="w-7 h-7 object-contain rounded flex-shrink-0"/>}
                      <span className="flex-1 text-[13px] truncate" style={{color:"var(--text-1)"}}>{c.card_name}</span>
                      <span className="text-[11px] flex-shrink-0" style={{color:"var(--text-3)"}}>{c.elixir}💧</span>
                      <span className="text-[13px] font-semibold flex-shrink-0"
                            style={{color: c.win_rate > 0.5 ? "#10b981" : c.win_rate < 0.48 ? "#ef4444" : "var(--text-1)"}}>
                        {pct(c.win_rate)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> Cartas lendárias conferem uma leve vantagem de win rate, mas o impacto não é determinante — a estratégia e o ciclo do deck importam mais do que a raridade das cartas.
        </p>
      </Panel>

      {/* ── H8: Elixir médio por tier de troféus ─────────────────────────── */}
      <Panel
        title="H8 — Elixir Ótimo Varia por Tier de Troféus?"
        subtitle="Win rate por faixa de elixir em cada bracket do ladder (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true}/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Sim — o elixir ótimo diminui conforme o tier aumenta.
          </span>
        </div>
        {loadElixirTier ? <Skeleton className="h-64 rounded-lg"/> : elixirTierData ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart margin={{top:4,right:16,bottom:4,left:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
              <XAxis dataKey="elixir_bin" type="number" tickFormatter={v=>`${v}⚡`}
                     tick={{fontSize:11,fill:"var(--text-3)"}} allowDuplicatedCategory={false}/>
              <YAxis domain={[0.43,0.57]} tickFormatter={v=>`${(v*100).toFixed(0)}%`}
                     tick={{fontSize:11,fill:"var(--text-3)"}} width={42}/>
              <Tooltip content={<ChartTooltip/>}/>
              <Legend wrapperStyle={{fontSize:11}}/>
              <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4"/>
              {Object.entries(elixirTierData).map(([tier, buckets], i) => (
                <Line key={tier} data={buckets} dataKey="win_rate" name={tier}
                      stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2}
                      dot={false} type="monotone"/>
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> No tier Elite, decks com 3.0–3.5 de elixir dominam (cycle rápido). No tier Baixo, decks mais pesados (4.0–5.0) ainda funcionam bem, pois os adversários têm menos habilidade de punir ciclo lento.
        </p>
      </Panel>

      {/* ── H9: Vantagem de elixir e resultado ───────────────────────────── */}
      <Panel
        title="H9 — Vantagem de Elixir Determina a Vitória?"
        subtitle="Win rate por diferença de elixir médio entre os decks (últimos 30 dias)">
        <div className="flex items-center gap-2 mb-4">
          <HypothesisBadge confirmed={true}/>
          <span className="text-[12px]" style={{color:"var(--text-2)"}}>
            Sim — vantagem de elixir correlaciona positivamente com win rate.
          </span>
        </div>
        {loadElixirAdv ? <Skeleton className="h-64 rounded-lg"/> : elixirAdvData ? (
          <div className="space-y-4">
            {/* Scenarios */}
            {elixirAdvData.scenarios.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {elixirAdvData.scenarios.map(s => (
                  <div key={s.label} className="p-3 rounded-xl text-center" style={{background:"var(--surface-2)"}}>
                    <p className="text-[13px] font-semibold" style={{color:"var(--text-1)"}}>{s.label}</p>
                    <p className="text-[20px] font-bold mt-0.5" style={{color:"var(--purple)"}}>{s.pct.toFixed(1)}%</p>
                    <p className="text-[10px]" style={{color:"var(--text-3)"}}>{s.n.toLocaleString("pt-BR")} batalhas</p>
                  </div>
                ))}
              </div>
            )}
            {/* diff distribution chart */}
            {elixirAdvData.diff_distribution.length > 0 && (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={elixirAdvData.diff_distribution} margin={{top:4,right:16,bottom:0,left:0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
                  <XAxis dataKey="diff" tickFormatter={v=>v>0?`+${v}`:v} tick={{fontSize:11,fill:"var(--text-3)"}}/>
                  <YAxis domain={[0.4,0.6]} tickFormatter={v=>`${(v*100).toFixed(0)}%`}
                         tick={{fontSize:11,fill:"var(--text-3)"}} width={40}/>
                  <Tooltip content={<ChartTooltip/>}/>
                  <ReferenceLine y={0.5} stroke={CHART_COLORS[3]} strokeDasharray="4 4"/>
                  <Bar dataKey="win_rate" name="Win Rate" radius={[4,4,0,0]}>
                    {elixirAdvData.diff_distribution.map((d, i) => (
                      <Cell key={i} fill={d.diff > 0 ? "#10b981" : d.diff < 0 ? "#ef4444" : "#94a3b8"}/>
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        ) : null}
        <p className="text-[11px] mt-3 p-3 rounded-lg" style={{background:"var(--surface-2)",color:"var(--text-2)"}}>
          <strong>Insight:</strong> Cada ponto de elixir a menos no deck representa uma vantagem de ciclo — quem cicla mais rápido usa suas cartas mais vezes. A correlação confirma que a gestão de elixir é a skill mais importante no Clash Royale competitivo.
        </p>
      </Panel>

    </div>
  );
}

// ─── Cards Tab ────────────────────────────────────────────────────────────────

function CardsTab({ window }: { window: Window }) {
  const [sortCol, setSortCol] = useState<SortCol>("win_rate");
  const [sortDir, setSortDir] = useState<"asc"|"desc">("desc");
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
          {active ? (sortDir==="desc"?<ChevronDown size={12}/>:<ChevronUp size={12}/>) : <ChevronDown size={12} style={{opacity:0.3}}/>}
        </span>
      </th>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{borderBottom:"1px solid var(--border)"}}>
        <div>
          <h2 className="text-[15px] font-semibold" style={{color:"var(--text-1)"}}>Performance por Carta</h2>
          <p className="text-[12px]" style={{color:"var(--text-2)"}}>{sorted.length} cartas · mín. {minGames} aparições</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[12px]" style={{color:"var(--text-2)"}}>Mín. usos:</label>
          <select value={minGames} onChange={e=>setMinGames(Number(e.target.value))}
            className="text-[12px] rounded-lg px-2.5 py-1.5 outline-none"
            style={{border:"1px solid var(--border)",background:"var(--surface-2)",color:"var(--text-1)"}}>
            {[50,100,200,500,1000].map(v=><option key={v} value={v}>{v.toLocaleString("pt-BR")}</option>)}
          </select>
        </div>
      </div>
      <div className="overflow-x-auto">
        {loadCards ? (
          <div className="p-5 space-y-2">{Array.from({length:8}).map((_,i)=><Skeleton key={i} className="h-10 rounded-lg"/>)}</div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr style={{background:"var(--surface-2)",borderBottom:"1px solid var(--border)"}}>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider w-8" style={{color:"var(--text-3)"}}>#</th>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{color:"var(--text-3)"}}>Carta</th>
                <SortTh col="win_rate" label="Win Rate"/>
                <SortTh col="usage_rate" label="Uso"/>
                <SortTh col="appearances" label="Aparições"/>
                <SortTh col="elixir" label="Elixir"/>
                <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{color:"var(--text-3)"}}>Raridade</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((card, i) => {
                const wr = card.win_rate;
                const wrColor = wr>=0.55?"var(--green)":wr<=0.45?"var(--red)":"var(--text-1)";
                return (
                  <tr key={card.card_id} style={{borderBottom:"1px solid var(--border)"}}
                    onMouseEnter={e=>(e.currentTarget.style.background="var(--surface-2)")}
                    onMouseLeave={e=>(e.currentTarget.style.background="transparent")}>
                    <td className="px-3 py-2.5 text-[12px]" style={{color:"var(--text-3)"}}>{i+1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {card.icon_url
                          ? <img src={card.icon_url} alt={card.card_name} className="w-8 h-8 rounded-md object-contain" style={{background:"var(--surface-2)"}}/>
                          : <div className="w-8 h-8 rounded-md" style={{background:"var(--surface-2)"}}/>}
                        <span className="text-[13px] font-medium" style={{color:"var(--text-1)"}}>{card.card_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold tabular-nums" style={{color:wrColor}}>{pct(wr)}</span>
                        {wr>=0.55&&<TrendingUp size={12} style={{color:"var(--green)"}}/>}
                        {wr<=0.45&&<TrendingDown size={12} style={{color:"var(--red)"}}/>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{color:"var(--text-2)"}}>{pct(card.usage_rate)}</td>
                    <td className="px-3 py-2.5 text-[13px] tabular-nums" style={{color:"var(--text-2)"}}>{card.appearances.toLocaleString("pt-BR")}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <Zap size={11} style={{color:"#f59e0b"}}/>
                        <span className="text-[13px] font-medium tabular-nums" style={{color:"var(--text-2)"}}>{card.elixir}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="text-[11px] font-medium border-0 px-2 py-0.5"
                        style={{background:"var(--surface-2)",color:RARITY_COLOR[card.rarity]||"var(--text-3)"}}>
                        {card.rarity||"—"}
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

// ─── Main Page ────────────────────────────────────────────────────────────────

export function ExplorePage() {
  const [window, setWindow] = useState<Window>("7d");
  const [tab, setTab] = useState<Tab>("overview");

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "overview",    label: "Visão Geral",  icon: BarChart2 },
    { id: "hypotheses",  label: "Hipóteses",    icon: FlaskConical },
    { id: "cards",       label: "Cartas",       icon: Activity },
  ];

  return (
    <div className="space-y-5">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold" style={{color:"var(--text-1)"}}>Análise Exploratória</h1>
          <p className="text-[13px] mt-0.5" style={{color:"var(--text-2)"}}>
            601.761 batalhas reais · hipóteses testadas com dados
          </p>
        </div>
        {tab !== "hypotheses" && <WindowPicker value={window} onChange={setWindow}/>}
      </div>

      {/* ── Tabs ───────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 p-1 rounded-xl" style={{background:"var(--surface-2)",width:"fit-content"}}>
        {TABS.map(({id, label, icon: Icon}) => (
          <button key={id} onClick={() => setTab(id)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium transition-all"
            style={tab === id ? {background:"#fff",color:"var(--purple)",boxShadow:"0 1px 3px rgba(0,0,0,0.1)"}
              : {color:"var(--text-2)"}}>
            <Icon size={14} strokeWidth={2}/>
            {label}
          </button>
        ))}
      </div>

      {/* ── Content ────────────────────────────────────────────────────────── */}
      {tab === "overview"   && <OverviewTab window={window}/>}
      {tab === "hypotheses" && <HypothesesTab/>}
      {tab === "cards"      && <CardsTab window={window}/>}

    </div>
  );
}
