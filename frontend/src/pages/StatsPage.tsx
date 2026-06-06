import { useQuery } from "@tanstack/react-query";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie,
} from "recharts";
import { metaApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { PageHeader } from "../components/ui/PageHeader";

const CROWN_COLORS = ["#2563eb", "#d97706", "#059669"];

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl p-3 text-xs shadow-lg" style={{ background: "#fff", border: "1px solid #e2e8f0" }}>
      <p className="font-semibold mb-1.5" style={{ color: "var(--text-2)" }}>{label}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <strong>{typeof p.value === "number" && p.value < 2 ? `${(p.value * 100).toFixed(1)}%` : p.value?.toLocaleString()}</strong>
        </p>
      ))}
    </div>
  );
}

export function StatsPage() {
  const { data: summary }    = useQuery({ queryKey: ["summary"],      queryFn: metaApi.summary    });
  const { data: crowns }     = useQuery({ queryKey: ["crowns"],       queryFn: metaApi.crowns     });
  const { data: elixir }     = useQuery({ queryKey: ["elixir"],       queryFn: metaApi.elixir     });
  const { data: levelsDeck } = useQuery({ queryKey: ["levels-deck"],  queryFn: metaApi.levelsDeck });

  const trophyData = summary
    ? Object.entries(summary.trophy_ranges).map(([range, count]) => ({ range, count }))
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
    ? levelsDeck.data.map(d => ({ level: d.deck_avg_level, wr: d.win_rate, games: d.games }))
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Statistics"
        description="Análise estatística das batalhas: distribuição de coroas, eficiência de elixir, nível de cartas e cobertura por faixa de troféus."
      />

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Total de batalhas"     value={summary.total_battles.toLocaleString()} accent="gold"   />
          <StatCard label="Elixir médio (winner)" value={summary.avg_elixir_winner.toFixed(2)}  accent="green"  />
          <StatCard label="Elixir médio (loser)"  value={summary.avg_elixir_loser.toFixed(2)}   accent="red"    />
          <StatCard label="Arenas analisadas"     value={summary.total_arenas}                   accent="blue"   />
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
                dataKey="elixir"
                stroke="#e2e8f0"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${(v as number).toFixed(1)}`}
                label={{ value: "Elixir médio do deck", position: "insideBottom", offset: -14, fill: "#94a3b8", fontSize: 11 }}
              />
              <YAxis
                stroke="#e2e8f0"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${((v as number) * 100).toFixed(0)}%`}
                domain={[0.44, 0.56]}
              />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0.5} stroke="#c7d2e4" strokeDasharray="4 2"
                label={{ value: "50%", fill: "#94a3b8", fontSize: 10, position: "right" }} />
              <Line
                type="monotone" dataKey="wr" name="Win Rate"
                stroke="var(--gold)" strokeWidth={2.5}
                dot={{ fill: "var(--gold)", r: 4 }} activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-40 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
            Carregando...
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Crown Distribution */}
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
            Distribuição de Coroas
          </h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Revela o ritmo do meta: muitas vitórias por 3 coroas = meta agressivo.
          </p>
          {crownData.length > 0 ? (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="55%" height={200}>
                <PieChart>
                  <Pie
                    data={crownData} cx="50%" cy="50%"
                    innerRadius={48} outerRadius={76}
                    dataKey="count" paddingAngle={3}
                    label={(props: { pct?: number; percent?: number }) =>
                      `${(((props.pct ?? props.percent ?? 0)) * 100).toFixed(0)}%`
                    }
                    labelLine={false}
                  >
                    {crownData.map((_, i) => (
                      <Cell key={i} fill={CROWN_COLORS[i % CROWN_COLORS.length]} fillOpacity={0.9} />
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
                    <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: CROWN_COLORS[i] }} />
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
          ) : (
            <div className="h-40 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
              Carregando...
            </div>
          )}
        </div>

        {/* Trophy Range Distribution */}
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
            Batalhas por Faixa de Troféus
          </h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Cobertura do dataset por faixa de habilidade. Maior densidade = análises mais confiáveis.
          </p>
          {trophyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={trophyData} layout="vertical" margin={{ top: 0, right: 36, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number" stroke="#e2e8f0"
                  tick={{ fill: "#94a3b8", fontSize: 10 }}
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                />
                <YAxis
                  type="category" dataKey="range" stroke="none"
                  tick={{ fill: "#525f7f", fontSize: 11 }} width={36}
                />
                <Tooltip
                  contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                  formatter={(v: unknown) => (v as number).toLocaleString()}
                />
                <Bar dataKey="count" name="Batalhas" radius={[0, 4, 4, 0]}>
                  {trophyData.map((_, i) => (
                    <Cell key={i} fill={`hsl(${220 + i * 18}, 65%, 55%)`} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
              Carregando...
            </div>
          )}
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
              Dados de nível indisponíveis neste dataset — rode scripts/fetch_level_sample.py
            </span>
          )}
        </p>
        {deckLevelData.length > 0 ? (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={deckLevelData} margin={{ top: 5, right: 20, left: 0, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="level" stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 11 }}
                label={{ value: "Nível médio", position: "insideBottom", offset: -14, fill: "#94a3b8", fontSize: 11 }}
              />
              <YAxis
                stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={v => `${((v as number) * 100).toFixed(0)}%`} domain={[0.4, 0.65]}
              />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine y={0.5} stroke="#c7d2e4" strokeDasharray="4 2" />
              <Bar dataKey="wr" name="Win Rate" fill="var(--purple)" fillOpacity={0.85} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-32 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
            {summary?.levels_available === false ? "Sem níveis no NDJSON atual" : "Carregando..."}
          </div>
        )}
      </div>

      {/* Elixir advantage */}
      {summary && (
        <div className="card">
          <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
            Elixir do Vencedor vs Perdedor
          </h2>
          <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
            Comparação direta do custo médio de elixir entre decks vencedores e perdedores.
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
            <div className="rounded-xl p-4 text-center col-span-2 md:col-span-1" style={{ background: "var(--gold-light)", border: "1px solid #fde68a" }}>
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
