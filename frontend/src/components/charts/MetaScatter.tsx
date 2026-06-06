import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, ResponsiveContainer, Label,
} from "recharts";
import type { CardStat } from "../../lib/api";

const QUADRANT_COLORS: Record<string, string> = {
  "Dominante":     "#dc2626",
  "Nichada":       "#059669",
  "Popular fraca": "#d97706",
  "Negligenciada": "#94a3b8",
};

const CustomDot = (props: { cx?: number; cy?: number; payload?: CardStat }) => {
  const { cx, cy, payload } = props;
  const color = QUADRANT_COLORS[payload?.quadrant ?? ""] ?? "#94a3b8";
  return (
    <g>
      <circle cx={cx} cy={cy} r={5.5} fill={color} fillOpacity={0.8} stroke="#fff" strokeWidth={1.5} />
    </g>
  );
};

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: CardStat }[] }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div
      className="rounded-xl p-3 text-xs shadow-lg"
      style={{ background: "#fff", border: "1px solid #e2e8f0", minWidth: 160 }}
    >
      <p className="font-bold text-[13px] mb-2" style={{ color: "#0f1419" }}>{d.card_name}</p>
      <div className="space-y-0.5">
        <p style={{ color: "#525f7f" }}>Win Rate: <span style={{ color: "#0f1419", fontWeight: 600 }}>{(d.win_rate * 100).toFixed(1)}%</span></p>
        <p style={{ color: "#525f7f" }}>Usage: <span style={{ color: "#0f1419", fontWeight: 600 }}>{(d.usage_rate * 100).toFixed(1)}%</span></p>
        <p style={{ color: "#525f7f" }}>Jogos: <span style={{ color: "#0f1419", fontWeight: 600 }}>{d.games_played.toLocaleString()}</span></p>
      </div>
      {d.quadrant && (
        <p className="mt-2 font-semibold text-[11px]" style={{ color: QUADRANT_COLORS[d.quadrant] }}>
          {d.quadrant}
        </p>
      )}
    </div>
  );
};

interface Props { data: CardStat[] }

export function MetaScatter({ data }: Props) {
  const avgWr = data.reduce((s, d) => s + d.win_rate, 0) / data.length * 100;
  const avgUr = data.reduce((s, d) => s + d.usage_rate, 0) / data.length * 100;

  return (
    <ResponsiveContainer width="100%" height={420}>
      <ScatterChart margin={{ top: 16, right: 24, bottom: 48, left: 24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis
          type="number" dataKey="usage_rate"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#e2e8f0"
          domain={[0, "dataMax + 0.01"]}
        >
          <Label value="Usage Rate (% de decks)" position="bottom" offset={28} fill="#94a3b8" fontSize={12} />
        </XAxis>
        <YAxis
          type="number" dataKey="win_rate"
          tickFormatter={v => `${(v * 100).toFixed(0)}%`}
          tick={{ fill: "#94a3b8", fontSize: 11 }} stroke="#e2e8f0"
          domain={["dataMin - 0.01", "dataMax + 0.01"]}
        >
          <Label value="Win Rate (%)" angle={-90} position="insideLeft" offset={10} fill="#94a3b8" fontSize={12} />
        </YAxis>
        <Tooltip content={<CustomTooltip />} />
        <ReferenceLine y={avgWr / 100} stroke="#c7d2e4" strokeDasharray="4 2" />
        <ReferenceLine x={avgUr / 100} stroke="#c7d2e4" strokeDasharray="4 2" />
        <Scatter data={data} shape={<CustomDot />} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
