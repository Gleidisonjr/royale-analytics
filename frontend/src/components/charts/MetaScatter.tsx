import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, ResponsiveContainer, Label,
} from "recharts";
import type { CardStat } from "../../lib/api";

const QUADRANT_COLORS: Record<string, string> = {
  "Dominante":     "#f85149",
  "Nichada":       "#3fb950",
  "Popular fraca": "#f5a623",
  "Negligenciada": "#475569",
};

const CustomDot = (props: any) => {
  const { cx, cy, payload } = props;
  const color = QUADRANT_COLORS[payload.quadrant] ?? "#94a3b8";
  return (
    <g>
      <circle cx={cx} cy={cy} r={5} fill={color} fillOpacity={0.85} stroke="#0d1117" strokeWidth={1} />
    </g>
  );
};

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d: CardStat = payload[0].payload;
  return (
    <div className="bg-[#161b22] border border-[#30363d] rounded-lg p-3 text-xs shadow-xl">
      <p className="font-bold text-[#f5a623] text-sm mb-1">{d.card_name}</p>
      <p className="text-slate-300">Win Rate: <span className="text-white font-semibold">{(d.win_rate * 100).toFixed(1)}%</span></p>
      <p className="text-slate-300">Usage: <span className="text-white font-semibold">{(d.usage_rate * 100).toFixed(1)}%</span></p>
      <p className="text-slate-300">Jogos: <span className="text-white font-semibold">{d.games_played.toLocaleString()}</span></p>
      <p className="mt-1 capitalize" style={{ color: QUADRANT_COLORS[d.quadrant ?? ""] }}>{d.quadrant}</p>
    </div>
  );
};

interface Props { data: CardStat[] }

export function MetaScatter({ data }: Props) {
  const avgWr = data.reduce((s, d) => s + d.win_rate, 0) / data.length * 100;
  const avgUr = data.reduce((s, d) => s + d.usage_rate, 0) / data.length * 100;

  return (
    <ResponsiveContainer width="100%" height={420}>
      <ScatterChart margin={{ top: 16, right: 24, bottom: 40, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#30363d" />
        <XAxis
          type="number" dataKey="usage_rate"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#30363d"
          domain={[0, "dataMax + 0.01"]}
        >
          <Label value="Usage Rate (% de decks)" position="bottom" offset={20} fill="#94a3b8" fontSize={12} />
        </XAxis>
        <YAxis
          type="number" dataKey="win_rate"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#30363d"
          domain={["dataMin - 0.01", "dataMax + 0.01"]}
        >
          <Label value="Win Rate (%)" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} />
        </YAxis>
        <Tooltip content={<CustomTooltip />} />
        <ReferenceLine y={avgWr / 100} stroke="#475569" strokeDasharray="4 2" />
        <ReferenceLine x={avgUr / 100} stroke="#475569" strokeDasharray="4 2" />
        <Scatter data={data} shape={<CustomDot />} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
