import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { matchupApi, type MatchupCard } from "../lib/api";

function wrColor(wr: number | null): string {
  if (wr === null) return "#1c2128";
  // Map 0.40→red, 0.50→neutral, 0.60→green
  const t = Math.max(0, Math.min(1, (wr - 0.40) / 0.20));
  if (t < 0.5) {
    const s = t * 2;
    const r = Math.round(248 * (1 - s) + 33 * s);
    const g = Math.round(81  * (1 - s) + 38 * s);
    const b = Math.round(73  * (1 - s) + 45 * s);
    return `rgb(${r},${g},${b})`;
  }
  const s = (t - 0.5) * 2;
  const r = Math.round(33  * (1 - s) + 63  * s);
  const g = Math.round(38  * (1 - s) + 185 * s);
  const b = Math.round(45  * (1 - s) + 80  * s);
  return `rgb(${r},${g},${b})`;
}

function wrTextColor(wr: number | null): string {
  if (wr === null) return "#4b5563";
  if (wr > 0.56 || wr < 0.44) return "#fff";
  return "#d1d5db";
}

interface TooltipState {
  row: MatchupCard;
  col: MatchupCard;
  wr: number | null;
  encounters: number;
  x: number;
  y: number;
}

export function MatchupPage() {
  const [topN, setTopN] = useState(15);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["matchup-matrix", topN],
    queryFn:  () => matchupApi.matrix(topN),
    refetchInterval: (q) => q.state.data?.ready === false ? 5000 : false,
  });

  const ready   = data?.ready ?? false;
  const cards   = data?.cards ?? [];
  const matrix  = data?.matrix ?? [];
  const encMat  = data?.encounters ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h2 className="font-bold text-white text-lg">Matriz de Matchup — Carta vs Carta</h2>
            <p className="text-slate-500 text-xs mt-1 max-w-xl">
              Win rate de cada carta quando presente no deck vencedor contra decks contendo a carta da coluna.
              Verde = vantagem, Vermelho = desvantagem. Células vazias = dados insuficientes (&lt;100 encontros).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Top cartas:</span>
            {[10, 15, 20].map(n => (
              <button
                key={n}
                onClick={() => setTopN(n)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  topN === n ? "bg-[#f5a623] text-black" : "bg-[#21262d] text-slate-300 hover:bg-[#30363d]"
                }`}
              >
                {n}×{n}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading / computing states */}
      {isLoading && (
        <div className="card h-48 flex items-center justify-center text-slate-500">
          Carregando...
        </div>
      )}

      {!isLoading && !ready && (
        <div className="card">
          <div className="flex flex-col items-center gap-3 py-10 text-slate-400">
            <div className="w-8 h-8 border-2 border-[#f5a623] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm">Computando matrix de matchup em background...</p>
            <p className="text-xs text-slate-600">Isso leva ~30s na primeira carga. A página atualiza automaticamente.</p>
          </div>
        </div>
      )}

      {ready && cards.length > 0 && (
        <div className="card overflow-hidden">
          {/* Legend */}
          <div className="flex items-center gap-6 mb-5 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded" style={{ background: wrColor(0.57) }} />
              <span className="text-xs text-slate-400">Vantagem (&gt;57%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded" style={{ background: wrColor(0.50) }} />
              <span className="text-xs text-slate-400">Neutro (50%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded" style={{ background: wrColor(0.43) }} />
              <span className="text-xs text-slate-400">Desvantagem (&lt;43%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-[#1c2128]" />
              <span className="text-xs text-slate-400">Sem dados</span>
            </div>
          </div>

          {/* Axis label */}
          <div className="text-center text-xs text-slate-500 mb-2">
            ← Carta do deck adversário (coluna)
          </div>

          {/* Heatmap scroll wrapper */}
          <div className="overflow-x-auto">
            <div style={{ display: "inline-block", minWidth: "max-content" }}>
              {/* Column headers */}
              <div className="flex ml-[120px] mb-1">
                {cards.map(c => (
                  <div
                    key={c.id}
                    className="flex flex-col items-center gap-0.5"
                    style={{ width: 44, flexShrink: 0 }}
                  >
                    {c.icon_url
                      ? <img src={c.icon_url} alt={c.name} className="w-7 h-7 object-contain" />
                      : <div className="w-7 h-7 bg-[#21262d] rounded" />
                    }
                    <span className="text-[8px] text-slate-500 text-center leading-tight w-10 truncate">
                      {c.name.split(" ")[0]}
                    </span>
                  </div>
                ))}
              </div>

              {/* Rows */}
              {cards.map((rowCard, i) => (
                <div key={rowCard.id} className="flex items-center mb-0.5">
                  {/* Row label */}
                  <div className="flex items-center gap-1.5 pr-2" style={{ width: 120, flexShrink: 0 }}>
                    {rowCard.icon_url
                      ? <img src={rowCard.icon_url} alt={rowCard.name} className="w-6 h-6 object-contain flex-shrink-0" />
                      : <div className="w-6 h-6 bg-[#21262d] rounded flex-shrink-0" />
                    }
                    <span className="text-xs text-slate-300 truncate">{rowCard.name}</span>
                  </div>

                  {/* Cells */}
                  {cards.map((colCard, j) => {
                    const wr  = matrix[i]?.[j] ?? null;
                    const enc = encMat[i]?.[j] ?? 0;
                    return (
                      <div
                        key={colCard.id}
                        style={{
                          width: 44,
                          height: 36,
                          flexShrink: 0,
                          background: wrColor(wr),
                          color: wrTextColor(wr),
                          fontSize: 10,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: wr !== null ? "pointer" : "default",
                          borderRadius: 3,
                          marginRight: 1,
                          fontWeight: 600,
                          transition: "opacity .1s",
                        }}
                        onMouseEnter={e => {
                          if (wr !== null)
                            setTooltip({ row: rowCard, col: colCard, wr, encounters: enc, x: e.clientX, y: e.clientY });
                        }}
                        onMouseMove={e => {
                          if (tooltip) setTooltip(t => t ? { ...t, x: e.clientX, y: e.clientY } : null);
                        }}
                        onMouseLeave={() => setTooltip(null)}
                      >
                        {wr !== null ? `${(wr * 100).toFixed(0)}%` : ""}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Row axis label */}
          <div className="text-xs text-slate-500 mt-3 ml-[120px]">
            ↑ Carta no deck vencedor (linha)
          </div>
        </div>
      )}

      {/* Tooltip portal */}
      {tooltip && (
        <div
          className="fixed z-50 bg-[#1c2128] border border-[#30363d] rounded-lg p-3 pointer-events-none text-xs shadow-xl"
          style={{ left: tooltip.x + 12, top: tooltip.y - 60 }}
        >
          <p className="text-white font-bold mb-1">
            {tooltip.row.name} vs {tooltip.col.name}
          </p>
          <p className="text-slate-400">
            Win rate de <span className="text-white">{tooltip.row.name}</span>:&nbsp;
            <span style={{ color: wrColor(tooltip.wr) }} className="font-bold">
              {tooltip.wr !== null ? `${(tooltip.wr * 100).toFixed(1)}%` : "—"}
            </span>
          </p>
          <p className="text-slate-500 mt-0.5">{tooltip.encounters.toLocaleString()} encontros</p>
        </div>
      )}

      {/* Interpretation note */}
      <div className="card text-xs text-slate-500 space-y-1">
        <p className="font-semibold text-slate-400">Como interpretar</p>
        <p>
          Cada célula mostra o win rate de decks contendo a carta da <strong className="text-slate-300">linha</strong> quando enfrentam decks contendo a carta da <strong className="text-slate-300">coluna</strong>.
          Isso não isola as cartas — é sempre influenciado pelo restante dos decks.
        </p>
        <p>
          Exemplo: célula verde em [Pekka × Goblin Barrel] indica que decks com Pekka tendem a vencer decks com Goblin Barrel com frequência acima da média.
        </p>
      </div>
    </div>
  );
}
