import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, ResponsiveContainer, Cell,
} from "recharts";
import type { CardStat } from "../../lib/api";

const RARITY_COLORS: Record<string, string> = {
  common:    "#94a3b8",
  rare:      "#2563eb",
  epic:      "#7c3aed",
  legendary: "#d97706",
  champion:  "#e11d48",
};

interface Props { data: CardStat[]; height?: number }

export function WinRateBar({ data, height = 480 }: Props) {
  const sorted = [...data].sort((a, b) => b.win_rate - a.win_rate).slice(0, 20);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={sorted}
        layout="vertical"
        margin={{ top: 4, right: 64, bottom: 4, left: 128 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
        <XAxis
          type="number"
          domain={[46, "dataMax + 1"]}
          tickFormatter={v => `${v}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }}
          stroke="#e2e8f0"
        />
        <YAxis
          type="category"
          dataKey="card_name"
          tick={{ fill: "#525f7f", fontSize: 11 }}
          stroke="none"
          width={122}
        />
        <Tooltip
          cursor={{ fill: "rgba(124,58,237,0.04)" }}
          contentStyle={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 10,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          }}
          labelStyle={{ color: "#0f1419", fontWeight: 600, marginBottom: 4 }}
          formatter={(val, _name, props) => [
            `${(Number(val)).toFixed(1)}%`,
            `WR  ·  usage ${((props?.payload as CardStat)?.usage_rate * 100 || 0).toFixed(1)}%  ·  n=${((props?.payload as CardStat)?.games_played || 0).toLocaleString()}`,
          ]}
          labelFormatter={label => label}
        />
        <ReferenceLine x={50} stroke="#c7d2e4" strokeDasharray="4 2" />
        <Bar dataKey={(d: CardStat) => d.win_rate * 100} radius={[0, 5, 5, 0]}>
          {sorted.map(entry => (
            <Cell
              key={entry.card_id}
              fill={RARITY_COLORS[entry.rarity] ?? "#94a3b8"}
              fillOpacity={0.85}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
