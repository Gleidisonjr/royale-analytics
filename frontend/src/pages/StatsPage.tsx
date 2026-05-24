import { useQuery } from "@tanstack/react-query";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie, Legend,
} from "recharts";
import { metaApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";

const GOLD   = "#f5a623";
const GREEN  = "#3fb950";
const RED    = "#f85149";
const BLUE   = "#58a6ff";
const PURPLE = "#bc8cff";

const CROWN_COLORS = [BLUE, GOLD, GREEN];

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#1c2128] border border-[#30363d] rounded-lg p-3 text-xs">
      <p className="text-slate-300 mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <strong>{typeof p.value === "number" && p.value < 2 ? `${(p.value * 100).toFixed(1)}%` : p.value?.toLocaleString()}</strong>
        </p>
      ))}
    </div>
  );
}

export function StatsPage() {
  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary });
  const { data: crowns }  = useQuery({ queryKey: ["crowns"],  queryFn: metaApi.crowns  });
  const { data: elixir }  = useQuery({ queryKey: ["elixir"],  queryFn: metaApi.elixir  });
  const { data: levelsDeck } = useQuery({ queryKey: ["levels-deck"], queryFn: metaApi.levelsDeck });

  const trophyData = summary
    ? Object.entries(summary.trophy_ranges)
        .map(([range, count]) => ({ range, count }))
    : [];

  const crownData = crowns?.map(c => ({
    name:  `${c.crowns} Coroa${c.crowns > 1 ? "s" : ""}`,
    count: c.count,
    pct:   c.pct,
  })) ?? [];

  const elixirData = elixir?.map(e => ({
    elixir: e.elixir_mid,
    wr:     e.win_rate,
    games:  e.games,
  })) ?? [];

  const deckLevelData = levelsDeck?.available
    ? levelsDeck.data.map(d => ({
        level: d.deck_avg_level,
        wr: d.win_rate,
        games: d.games,
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Total de batalhas"    value={summary.total_battles.toLocaleString()} accent="gold"  />
          <StatCard label="Elixir médio (winner)" value={summary.avg_elixir_winner.toFixed(2)}  accent="green" />
          <StatCard label="Elixir médio (loser)"  value={summary.avg_elixir_loser.toFixed(2)}   accent="red"   />
          <StatCard label="Arenas analisadas"     value={summary.total_arenas}                   accent="blue"  />
        </div>
      )}

      {/* Elixir vs Win Rate */}
      <div className="card">
        <h2 className="font-bold text-white mb-1">Custo Médio de Elixir × Win Rate</h2>
        <p className="text-slate-500 text-xs mb-4">
          Revela a faixa de elixir ótima no meta atual. Decks muito baratos ou muito caros tendem a perder mais.
        </p>
        {elixirData.length > 0 ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={elixirData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
              <XAxis
                dataKey="elixir"
                stroke="#4b5563"
                tick={{ fill: "#6b7280", fontSize: 11 }}
                tickFormatter={v => `${v.toFixed(1)}`}
                label={{ value: "Elixir médio do deck", position: "insideBottom", offset: -2, fill: "#6b7280", fontSize: 11 }}
              />
              <YAxis
                stroke="#4b5563"
                tick={{ fill: "#6b7280", fontSize: 11 }}
                tickFormatter={v => `${(v * 100).toFixed(0)}%`}
                domain={[0.44, 0.56]}
              />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={0.5} stroke="#30363d" strokeDasharray="4 4" label={{ value: "50%", fill: "#6b7280", fontSize: 10, position: "right" }} />
              <Line
                type="monotone"
                dataKey="wr"
                name="Win Rate"
                stroke={GOLD}
                strokeWidth={2.5}
                dot={{ fill: GOLD, r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-40 flex items-center justify-center text-slate-500 text-sm">Carregando...</div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Crown Distribution */}
        <div className="card">
          <h2 className="font-bold text-white mb-1">Distribuição de Coroas</h2>
          <p className="text-slate-500 text-xs mb-4">
            Revela o ritmo do meta: muitas vitórias por 3 coroas = meta agressivo.
          </p>
          {crownData.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="60%" height={200}>
                <PieChart>
                  <Pie
                    data={crownData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    dataKey="count"
                    paddingAngle={3}
                    label={(props: any) => `${((props.pct ?? props.percent ?? 0) * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {crownData.map((_, i) => (
                      <Cell key={i} fill={CROWN_COLORS[i % CROWN_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => v.toLocaleString()} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-3">
                {crownData.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: CROWN_COLORS[i] }} />
                    <div>
                      <p className="text-sm text-slate-200 font-medium">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.count.toLocaleString()} vitórias · {(c.pct * 100).toFixed(1)}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-40 flex items-center justify-center text-slate-500 text-sm">Carregando...</div>
          )}
        </div>

        {/* Trophy Range Distribution */}
        <div className="card">
          <h2 className="font-bold text-white mb-1">Batalhas por Faixa de Troféus</h2>
          <p className="text-slate-500 text-xs mb-4">
            Cobertura do dataset por faixa de habilidade. Maior densidade = análises mais confiáveis.
          </p>
          {trophyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={trophyData} layout="vertical" margin={{ top: 0, right: 30, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#21262d" horizontal={false} />
                <XAxis type="number" stroke="#4b5563" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={(v: any) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="range" stroke="#4b5563" tick={{ fill: "#9ca3af", fontSize: 11 }} width={36} />
                <Tooltip formatter={(v: any) => v.toLocaleString()} />
                <Bar dataKey="count" name="Batalhas" radius={[0, 3, 3, 0]}>
                  {trophyData.map((_, i) => (
                    <Cell key={i} fill={`hsl(${200 + i * 20}, 60%, 55%)`} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-slate-500 text-sm">Carregando...</div>
          )}
        </div>
      </div>

      {/* Deck avg level vs win rate */}
      <div className="card">
        <h2 className="font-bold text-white mb-1">Nivel Medio do Deck x Win Rate</h2>
        <p className="text-slate-500 text-xs mb-4">
          Win rate do vencedor por nivel medio das 8 cartas (intervalo Wilson 95%).
          {!summary?.levels_available && (
            <span className="block mt-2 text-amber-500/90">
              Dados de nivel indisponiveis neste dataset — rode scripts/fetch_level_sample.py
            </span>
          )}
        </p>
        {deckLevelData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={deckLevelData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
              <XAxis dataKey="level" stroke="#4b5563" tick={{ fill: "#6b7280", fontSize: 11 }} label={{ value: "Nivel medio", position: "insideBottom", offset: -2, fill: "#6b7280", fontSize: 11 }} />
              <YAxis stroke="#4b5563" tick={{ fill: "#6b7280", fontSize: 11 }} tickFormatter={v => `${(v * 100).toFixed(0)}%`} domain={[0.4, 0.65]} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={0.5} stroke="#30363d" strokeDasharray="4 4" />
              <Bar dataKey="wr" name="Win Rate" fill={PURPLE} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-32 flex items-center justify-center text-slate-500 text-sm">
            {summary?.levels_available === false ? "Sem niveis no NDJSON atual" : "Carregando..."}
          </div>
        )}
      </div>

      {/* Elixir advantage analysis */}
      <div className="card">
        <h2 className="font-bold text-white mb-1">Elixir do Vencedor vs Perdedor</h2>
        <p className="text-slate-500 text-xs mb-4">
          Comparação direta do custo médio de elixir entre decks vencedores e perdedores por faixa.
        </p>
        {summary && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-2">
            <div className="bg-[#21262d] rounded-lg p-4 text-center">
              <p className="text-3xl font-bold" style={{ color: GREEN }}>{summary.avg_elixir_winner.toFixed(2)}</p>
              <p className="text-slate-400 text-xs mt-1">Elixir médio — Vencedores</p>
            </div>
            <div className="bg-[#21262d] rounded-lg p-4 text-center">
              <p className="text-3xl font-bold" style={{ color: RED }}>{summary.avg_elixir_loser.toFixed(2)}</p>
              <p className="text-slate-400 text-xs mt-1">Elixir médio — Perdedores</p>
            </div>
            <div className="bg-[#21262d] rounded-lg p-4 text-center col-span-2 md:col-span-1">
              <p className="text-3xl font-bold" style={{ color: GOLD }}>
                {summary.avg_elixir_winner > summary.avg_elixir_loser ? "+" : ""}
                {(summary.avg_elixir_winner - summary.avg_elixir_loser).toFixed(3)}
              </p>
              <p className="text-slate-400 text-xs mt-1">Diferença winner − loser</p>
              <p className="text-slate-500 text-xs mt-0.5">
                {summary.avg_elixir_winner > summary.avg_elixir_loser
                  ? "Decks mais caros tendem a vencer"
                  : "Decks mais baratos tendem a vencer"}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
