import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, Legend, ResponsiveContainer, Tooltip,
} from "recharts";
import { GitCompareArrows, Search, Trophy } from "lucide-react";
import { compareApi, metaApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { CardImage } from "../components/ui/CardImage";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

const COLOR_A = "#d97706"; // gold
const COLOR_B = "#2563eb"; // blue

function WRBar({ wr }: { wr: number }) {
  const pct = Math.max(0, Math.min(100, ((wr - 0.40) / 0.22) * 100));
  const color = wr >= 0.5 ? "var(--wr-vhigh)" : "var(--wr-vlow)";
  return (
    <div className="space-y-1">
      <span className="text-3xl font-bold tabular-nums" style={{ color }}>
        {(wr * 100).toFixed(1)}%
      </span>
      <div className="h-1.5 rounded-full" style={{ background: "var(--border)" }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function ComparePage() {
  const [tagA, setTagA]   = useState("");
  const [tagB, setTagB]   = useState("");
  const [query, setQuery] = useState<{ a: string; b: string } | null>(null);

  useQuery({ queryKey: ["meta-summary-compare"], queryFn: metaApi.summary });

  const { data, isLoading, error } = useQuery({
    queryKey: ["compare", query?.a, query?.b],
    queryFn:  () => compareApi.get(query!.a, query!.b),
    enabled:  !!query?.a && !!query?.b,
  });

  const radarData = data?.dimensions.map(d => ({
    dimension: d.label,
    a: data.radar_a[d.key] ?? 0,
    b: data.radar_b[d.key] ?? 0,
  })) ?? [];

  function handleCompare() {
    const a = tagA.trim().replace("#", "");
    const b = tagB.trim().replace("#", "");
    if (a.length >= 3 && b.length >= 3) setQuery({ a, b });
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <PageHeader
        title="Player Compare"
        description="Compara dois perfis via API live — win rate, ladder, troféus, nível de cartas e eficiência de elixir."
      />

      {/* Search form */}
      <div className="card">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
            <input
              value={tagA}
              onChange={e => setTagA(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleCompare()}
              placeholder="Jogador A — ex: #ABC123"
              className="input pl-9"
              style={{ borderLeftColor: COLOR_A, borderLeftWidth: 2 }}
            />
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
            <input
              value={tagB}
              onChange={e => setTagB(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleCompare()}
              placeholder="Jogador B — ex: #XYZ789"
              className="input pl-9"
              style={{ borderLeftColor: COLOR_B, borderLeftWidth: 2 }}
            />
          </div>
        </div>
        <button type="button" onClick={handleCompare} className="btn-primary flex items-center gap-1.5">
          <GitCompareArrows size={14} /> Comparar
        </button>
      </div>

      {isLoading && (
        <div className="card h-40 flex items-center justify-center" style={{ color: "var(--text-3)" }}>
          Buscando perfis...
        </div>
      )}

      {error && (
        <div className="card text-sm" style={{ borderColor: "#fecaca", color: "var(--wr-vlow)", background: "#fef2f2" }}>
          Não foi possível comparar — verifique as tags e o token da API.
        </div>
      )}

      {data && (
        <>
          {/* Player profile cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[data.player_a, data.player_b].map((p, i) => (
              <div
                key={p.tag}
                className="rounded-xl overflow-hidden"
                style={{
                  background: "#fff",
                  border: "1px solid var(--border)",
                  borderTopWidth: 3,
                  borderTopColor: i === 0 ? COLOR_A : COLOR_B,
                }}
              >
                <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-[16px]" style={{ color: "var(--text-1)" }}>{p.name}</h3>
                      <span className="text-[12px] font-mono" style={{ color: "var(--text-3)" }}>{p.tag}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Trophy size={16} style={{ color: "var(--gold)" }} />
                      <span className="text-xl font-bold tabular-nums" style={{ color: "var(--gold)" }}>
                        {p.trophies.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
                  <p className="text-[10px] uppercase tracking-widest font-semibold mb-2" style={{ color: "var(--text-3)" }}>
                    Win Rate global
                  </p>
                  <WRBar wr={p.win_rate} />
                </div>

                <div className="grid grid-cols-2 gap-3 p-4">
                  <StatCard label="WR Ladder"   value={`${(p.ladder_summary.win_rate * 100).toFixed(1)}%`} accent="purple"   />
                  <StatCard label="Troféus máx" value={p.best_trophies ?? p.trophies}                      accent="gold"   />
                  <StatCard label="Nível médio" value={p.avg_card_level?.toFixed(1) ?? "—"}                accent="gold"   />
                  <StatCard label="Cartas max"  value={p.cards_maxed ?? 0}                                 accent="green"  />
                </div>
              </div>
            ))}
          </div>

          {/* Head-to-head comparison */}
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
            <div className="px-4 py-3 text-[14px] font-bold" style={{ borderBottom: "1px solid var(--border)", color: "var(--text-1)" }}>
              Comparação direta
            </div>
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {[
                { label: "Win Rate global",  a: `${(data.player_a.win_rate * 100).toFixed(1)}%`,                b: `${(data.player_b.win_rate * 100).toFixed(1)}%`,                winnerA: data.player_a.win_rate >= data.player_b.win_rate },
                { label: "WR Ladder",        a: `${(data.player_a.ladder_summary.win_rate * 100).toFixed(1)}%`, b: `${(data.player_b.ladder_summary.win_rate * 100).toFixed(1)}%`, winnerA: data.player_a.ladder_summary.win_rate >= data.player_b.ladder_summary.win_rate },
                { label: "Troféus",          a: data.player_a.trophies.toLocaleString(),                        b: data.player_b.trophies.toLocaleString(),                        winnerA: data.player_a.trophies >= data.player_b.trophies },
                { label: "Vitórias totais",  a: (data.player_a.wins ?? 0).toLocaleString(),                     b: (data.player_b.wins ?? 0).toLocaleString(),                     winnerA: (data.player_a.wins ?? 0) >= (data.player_b.wins ?? 0) },
              ].map(row => (
                <div key={row.label} className="grid grid-cols-3 items-center">
                  <div
                    className="px-4 py-2.5 text-right font-mono text-[13px] font-bold"
                    style={{ color: row.winnerA ? COLOR_A : "var(--text-2)" }}
                  >
                    {row.a}
                  </div>
                  <div className="px-2 py-2.5 text-center text-[11px] uppercase tracking-wider" style={{ color: "var(--text-3)" }}>
                    {row.label}
                  </div>
                  <div
                    className="px-4 py-2.5 text-left font-mono text-[13px] font-bold"
                    style={{ color: !row.winnerA ? COLOR_B : "var(--text-2)" }}
                  >
                    {row.b}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[data.player_a, data.player_b].map((p, i) => (
              <div
                key={p.tag}
                className="rounded-xl overflow-hidden"
                style={{ background: "#fff", border: "1px solid var(--border)" }}
              >
                <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: i === 0 ? COLOR_A : COLOR_B }} />
                  <span className="text-[13px] font-semibold" style={{ color: "var(--text-1)" }}>
                    {p.name} — Cartas favoritas
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 p-4">
                  {p.top_cards_used.slice(0, 8).map(card => (
                    <div key={card.id} className="flex flex-col items-center gap-1 w-14">
                      <CardImage iconUrl={card.icon_url} name={card.name} size="sm" showTooltip />
                      <span className="text-[9px] text-center leading-tight" style={{ color: "var(--text-3)" }}>
                        {card.uses}×
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Radar */}
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
            <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
              <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>Radar comparativo</h2>
              <p className="text-[12px] mt-0.5" style={{ color: "var(--text-3)" }}>
                Dimensões normalizadas: 0 = mínimo do dataset, 1 = máximo
              </p>
            </div>
            <div className="p-4">
              <ResponsiveContainer width="100%" height={360}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="dimension" tick={{ fill: "var(--text-2)", fontSize: 11 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 1]} tick={{ fill: "var(--text-3)", fontSize: 9 }} />
                  <Radar name={data.player_a.name} dataKey="a" stroke={COLOR_A} fill={COLOR_A} fillOpacity={0.18} strokeWidth={2} />
                  <Radar name={data.player_b.name} dataKey="b" stroke={COLOR_B} fill={COLOR_B} fillOpacity={0.15} strokeWidth={2} />
                  <Legend wrapperStyle={{ color: "var(--text-2)", fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: "#fff", border: "1px solid #e2e8f0",
                      borderRadius: 10, color: "var(--text-1)",
                    }}
                    formatter={(v: unknown) => `${(Number(v) * 100).toFixed(1)}%`}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
