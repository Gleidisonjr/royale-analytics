import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, ResponsiveContainer, Cell,
} from "recharts";
import type { CardStat } from "../../lib/api";

const RARITY_COLORS: Record<string, string> = {
  common:    "#94a3b8",
  rare:      "#f59e0b",
  epic:      "#a855f7",
  legendary: "#f5a623",
  champion:  "#ef4444",
};

interface Props { data: CardStat[]; height?: number }

export function WinRateBar({ data, height = 480 }: Props) {
  const sorted = [...data].sort((a, b) => b.win_rate - a.win_rate).slice(0, 20);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={sorted}
        layout="vertical"
        margin={{ top: 4, right: 60, bottom: 4, left: 120 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#30363d" horizontal={false} />
        <XAxis
          type="number"
          domain={[46, "dataMax + 1"]}
          tickFormatter={v => `${v}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }}
          stroke="#30363d"
        />
        <YAxis
          type="category"
          dataKey="card_name"
          tick={{ fill: "#e2e8f0", fontSize: 11 }}
          stroke="none"
          width={115}
        />
        <Tooltip
          cursor={{ fill: "#ffffff0a" }}
          contentStyle={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 8 }}
          labelStyle={{ color: "#f5a623", fontWeight: 600 }}
          formatter={(val: any, _name: any, props: any) => [
            `${(val * 100).toFixed(1)}%`,
            `WR  •  usage ${(props.payload.usage_rate * 100).toFixed(1)}%  •  n=${props.payload.games_played.toLocaleString()}`,
          ]}
          labelFormatter={label => label}
        />
        <ReferenceLine x={50} stroke="#475569" strokeDasharray="4 2" />
        <Bar dataKey={d => d.win_rate * 100} radius={[0, 4, 4, 0]}>
          {sorted.map(entry => (
            <Cell key={entry.card_id} fill={RARITY_COLORS[entry.rarity] ?? "#94a3b8"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
