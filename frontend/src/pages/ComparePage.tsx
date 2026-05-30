import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, Legend, ResponsiveContainer, Tooltip,
} from "recharts";
import { GitCompareArrows } from "lucide-react";
import { compareApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { CardImage } from "../components/ui/CardImage";

const GOLD = "#f5a623";
const BLUE = "#58a6ff";

export function ComparePage() {
  const [tagA, setTagA] = useState("");
  const [tagB, setTagB] = useState("");
  const [query, setQuery] = useState<{ a: string; b: string } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["compare", query?.a, query?.b],
    queryFn: () => compareApi.get(query!.a, query!.b),
    enabled: !!query?.a && !!query?.b,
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
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="card">
        <h2 className="font-bold text-white mb-1 flex items-center gap-2">
          <GitCompareArrows size={18} className="text-[#f5a623]" />
          Comparador de Jogadores
        </h2>
        <p className="text-slate-500 text-xs mb-4">
          Compara dois perfis via API live — win rate, ladder recente, trofeus, nivel de cartas e eficiencia de elixir.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <input
            value={tagA}
            onChange={e => setTagA(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleCompare()}
            placeholder="Jogador A (ex: #ABC123)"
            className="bg-[#21262d] border border-[#30363d] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#f5a623]"
          />
          <input
            value={tagB}
            onChange={e => setTagB(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleCompare()}
            placeholder="Jogador B (ex: #XYZ789)"
            className="bg-[#21262d] border border-[#30363d] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#58a6ff]"
          />
        </div>
        <button
          type="button"
          onClick={handleCompare}
          className="bg-[#f5a623] text-black px-5 py-2 rounded-lg font-semibold text-sm hover:bg-yellow-400 transition-colors"
        >
          Comparar
        </button>
      </div>

      {isLoading && (
        <div className="card h-40 flex items-center justify-center text-slate-500">Buscando perfis...</div>
      )}

      {error && (
        <div className="card border-red-900/60 text-red-400 text-sm">
          Nao foi possivel comparar — verifique as tags e o token da API.
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[data.player_a, data.player_b].map((p, i) => (
              <div
                key={p.tag}
                className="card border-l-[3px]"
                style={{ borderLeftColor: i === 0 ? GOLD : BLUE }}
              >
                <h3 className="font-bold text-white text-lg">{p.name}</h3>
                <p className="text-slate-400 text-sm mb-4">
                  {p.tag} · {p.trophies.toLocaleString()} trofeus
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Win Rate" value={`${(p.win_rate * 100).toFixed(1)}%`} accent="green" />
                  <StatCard label="WR Ladder" value={`${(p.ladder_summary.win_rate * 100).toFixed(1)}%`} accent="blue" />
                  <StatCard label="Nivel cartas" value={p.avg_card_level?.toFixed(1) ?? "—"} accent="gold" />
                  <StatCard label="Cartas max" value={p.cards_maxed ?? 0} accent="gold" />
                </div>
              </div>
            ))}
          </div>

          {/* Top cards by player */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[data.player_a, data.player_b].map((p, i) => (
              <div key={p.tag} className="card">
                <h3 className="font-semibold text-white text-sm mb-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: i === 0 ? GOLD : BLUE }} />
                  {p.name} — Cartas favoritas
                </h3>
                <div className="flex flex-wrap gap-2">
                  {p.top_cards_used.slice(0, 8).map(card => (
                    <div key={card.id} className="flex flex-col items-center gap-1 w-14">
                      <CardImage iconUrl={card.icon_url} name={card.name} size="sm" showTooltip />
                      <span className="text-[9px] text-slate-500 text-center leading-tight">{card.uses}×</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <h2 className="font-bold text-white mb-4">Radar comparativo</h2>
            <ResponsiveContainer width="100%" height={360}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="#30363d" />
                <PolarAngleAxis dataKey="dimension" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                <PolarRadiusAxis angle={30} domain={[0, 1]} tick={{ fill: "#6b7280", fontSize: 9 }} />
                <Radar name={data.player_a.name} dataKey="a" stroke={GOLD} fill={GOLD} fillOpacity={0.25} />
                <Radar name={data.player_b.name} dataKey="b" stroke={BLUE} fill={BLUE} fillOpacity={0.2} />
                <Legend />
                <Tooltip
                  contentStyle={{ background: "#1c2128", border: "1px solid #30363d", borderRadius: 8 }}
                  formatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
