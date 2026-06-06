import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { matchupApi, type MatchupCard } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

function wrColor(wr: number | null): string {
  if (wr === null) return "var(--border)";
  const t = Math.max(0, Math.min(1, (wr - 0.40) / 0.20));
  if (t < 0.5) {
    const s = t * 2;
    // red-light (#fecaca) → neutral (#f1f5f9)
    const r = Math.round(254 * (1 - s) + 241 * s);
    const g = Math.round(202 * (1 - s) + 245 * s);
    const b = Math.round(202 * (1 - s) + 249 * s);
    return `rgb(${r},${g},${b})`;
  }
  const s = (t - 0.5) * 2;
  // neutral (#f1f5f9) → green-light (#a7f3d0)
  const r = Math.round(241 * (1 - s) + 167 * s);
  const g = Math.round(245 * (1 - s) + 243 * s);
  const b = Math.round(249 * (1 - s) + 208 * s);
  return `rgb(${r},${g},${b})`;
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
  const [topN, setTopN]               = useState(15);
  const [tooltip, setTooltip]         = useState<TooltipState | null>(null);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["matchup-matrix", topN],
    queryFn:  () => matchupApi.matrix(topN),
    refetchInterval: (q) => q.state.data?.ready === false ? 5000 : false,
  });

  const ready  = data?.ready ?? false;
  const cards  = data?.cards ?? [];
  const matrix = data?.matrix ?? [];
  const encMat = data?.encounters ?? [];

  const selectedMatchups = useMemo(() => {
    if (selectedRow === null || !ready) return null;
    const pairs = cards
      .map((colCard, j) => ({
        card: colCard,
        wr:   matrix[selectedRow]?.[j] ?? null,
        enc:  encMat[selectedRow]?.[j] ?? 0,
      }))
      .filter(p => p.wr !== null && p.enc >= 100);
    const sorted = [...pairs].sort((a, b) => (b.wr ?? 0) - (a.wr ?? 0));
    return {
      card:  cards[selectedRow],
      best:  sorted.slice(0, 5),
      worst: [...sorted].reverse().slice(0, 5),
    };
  }, [selectedRow, cards, matrix, encMat, ready]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Matchup Matrix"
        description="Win rate de cada carta quando presente no deck vencedor contra decks contendo a carta da coluna. Clique em uma linha para ver melhores e piores matchups."
      />

      {/* Controls + legend */}
      <div className="card flex items-center justify-between flex-wrap gap-3 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
            Top cartas
          </span>
          {[10, 15, 20].map(n => (
            <button
              key={n}
              onClick={() => setTopN(n)}
              className="px-3 py-1 rounded text-[12px] font-medium transition-all"
              style={
                topN === n
                  ? { background: "var(--blue)", color: "#fff" }
                  : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }
              }
            >
              {n}×{n}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {([
            { wr: 0.57, label: "Vantagem" },
            { wr: 0.50, label: "Neutro" },
            { wr: 0.43, label: "Desvantagem" },
          ] as const).map(({ wr, label }) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: wrColor(wr) }} />
              <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{label}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: "var(--border)" }} />
            <span className="text-[11px]" style={{ color: "var(--text-3)" }}>Sem dados</span>
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="card h-48 flex items-center justify-center" style={{ color: "var(--text-3)" }}>
          Carregando...
        </div>
      )}

      {!isLoading && !ready && (
        <div className="card">
          <div className="flex flex-col items-center gap-3 py-10" style={{ color: "var(--text-2)" }}>
            <div
              className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
              style={{ borderColor: "var(--blue)", borderTopColor: "transparent" }}
            />
            <p className="text-sm">Computando matrix de matchup em background...</p>
            <p className="text-[12px]" style={{ color: "var(--text-3)" }}>
              Isso leva ~30s na primeira carga. A página atualiza automaticamente.
            </p>
          </div>
        </div>
      )}

      {ready && cards.length > 0 && (
        <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
            <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
              ← Carta do deck adversário (coluna) &nbsp;·&nbsp; ↑ Carta no deck vencedor (linha)
              {selectedRow !== null && (
                <span style={{ color: "var(--blue)" }}> &nbsp;· Selecionado: {cards[selectedRow]?.name}</span>
              )}
            </p>
          </div>

          <div className="overflow-x-auto p-4">
            <div style={{ display: "inline-block", minWidth: "max-content" }}>
              {/* Column headers */}
              <div className="flex ml-[132px] mb-1">
                {cards.map(c => (
                  <div key={c.id} className="flex flex-col items-center gap-0.5" style={{ width: 44, flexShrink: 0 }}>
                    {c.icon_url
                      ? <img src={c.icon_url} alt={c.name} className="w-7 h-7 object-contain" />
                      : <div className="w-7 h-7 rounded" style={{ background: "var(--surface-2)" }} />
                    }
                    <span className="text-[8px] text-center leading-tight w-10 truncate" style={{ color: "var(--text-3)" }}>
                      {c.name.split(" ")[0]}
                    </span>
                  </div>
                ))}
              </div>

              {/* Rows */}
              {cards.map((rowCard, i) => (
                <div key={rowCard.id} className="flex items-center mb-0.5">
                  <button
                    onClick={() => setSelectedRow(prev => prev === i ? null : i)}
                    className="flex items-center gap-1.5 rounded transition-colors text-left"
                    style={{
                      width: 132, flexShrink: 0,
                      background: selectedRow === i ? "var(--blue-light)" : "transparent",
                      border: selectedRow === i ? "1px solid #bfdbfe" : "1px solid transparent",
                      padding: "2px 6px",
                    }}
                  >
                    {rowCard.icon_url
                      ? <img src={rowCard.icon_url} alt={rowCard.name} className="w-5 h-5 object-contain flex-shrink-0" />
                      : <div className="w-5 h-5 rounded flex-shrink-0" style={{ background: "var(--surface-2)" }} />
                    }
                    <span className="text-[11px] truncate" style={{ color: selectedRow === i ? "var(--blue)" : "var(--text-2)" }}>
                      {rowCard.name}
                    </span>
                  </button>

                  {/* Cells */}
                  {cards.map((colCard, j) => {
                    const wr  = matrix[i]?.[j] ?? null;
                    const enc = encMat[i]?.[j] ?? 0;
                    return (
                      <div
                        key={colCard.id}
                        style={{
                          width: 44, height: 34, flexShrink: 0,
                          background: wrColor(wr),
                          color: "var(--text-1)",
                          fontSize: 10, fontWeight: 600,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          cursor: wr !== null ? "pointer" : "default",
                          borderRadius: 3,
                          marginRight: 1,
                          transition: "opacity .1s",
                          opacity: selectedRow !== null && selectedRow !== i ? 0.45 : 1,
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
        </div>
      )}

      {/* Best / Worst matchups panel */}
      {selectedMatchups && (
        <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
            {selectedMatchups.card.icon_url && (
              <img src={selectedMatchups.card.icon_url} alt={selectedMatchups.card.name} className="w-6 h-6 object-contain" />
            )}
            <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>
              Matchups: {selectedMatchups.card.name}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
            <div style={{ borderRight: "1px solid var(--border)" }}>
              <p className="px-4 py-2 text-[11px] uppercase tracking-wider font-semibold"
                style={{ borderBottom: "1px solid var(--border)", color: "var(--wr-vhigh)" }}>
                Melhores matchups
              </p>
              {selectedMatchups.best.map(p => (
                <div
                  key={p.card.id}
                  className="flex items-center justify-between px-4 py-2.5 transition-colors"
                  style={{ borderBottom: "1px solid var(--border)" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >
                  <div className="flex items-center gap-2">
                    {p.card.icon_url && (
                      <img src={p.card.icon_url} alt={p.card.name} className="w-5 h-5 object-contain" />
                    )}
                    <span className="text-[13px]" style={{ color: "var(--text-1)" }}>{p.card.name}</span>
                    <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{p.enc.toLocaleString()} enc</span>
                  </div>
                  <WinRateCell wr={p.wr!} />
                </div>
              ))}
            </div>

            <div>
              <p className="px-4 py-2 text-[11px] uppercase tracking-wider font-semibold"
                style={{ borderBottom: "1px solid var(--border)", color: "var(--wr-vlow)" }}>
                Piores matchups
              </p>
              {selectedMatchups.worst.map(p => (
                <div
                  key={p.card.id}
                  className="flex items-center justify-between px-4 py-2.5 transition-colors"
                  style={{ borderBottom: "1px solid var(--border)" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >
                  <div className="flex items-center gap-2">
                    {p.card.icon_url && (
                      <img src={p.card.icon_url} alt={p.card.name} className="w-5 h-5 object-contain" />
                    )}
                    <span className="text-[13px]" style={{ color: "var(--text-1)" }}>{p.card.name}</span>
                    <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{p.enc.toLocaleString()} enc</span>
                  </div>
                  <WinRateCell wr={p.wr!} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 rounded-xl p-3 pointer-events-none shadow-xl text-xs"
          style={{
            left: tooltip.x + 12, top: tooltip.y - 60,
            background: "#fff", border: "1px solid var(--border-hi)",
            boxShadow: "0 8px 24px rgba(15,20,25,0.1)",
          }}
        >
          <p className="font-bold mb-1" style={{ color: "var(--text-1)" }}>
            {tooltip.row.name} vs {tooltip.col.name}
          </p>
          <p style={{ color: "var(--text-2)" }}>
            Win rate: <span style={{ color: tooltip.wr !== null && tooltip.wr >= 0.5 ? "var(--wr-vhigh)" : "var(--wr-vlow)", fontWeight: 700 }}>
              {tooltip.wr !== null ? `${(tooltip.wr * 100).toFixed(1)}%` : "—"}
            </span>
          </p>
          <p className="mt-0.5" style={{ color: "var(--text-3)" }}>
            {tooltip.encounters.toLocaleString()} encontros
          </p>
        </div>
      )}

      {/* Interpretation note */}
      <div className="card text-[12px] space-y-1" style={{ color: "var(--text-3)" }}>
        <p className="font-semibold" style={{ color: "var(--text-2)" }}>Como interpretar</p>
        <p>
          Cada célula mostra o win rate de decks contendo a carta da{" "}
          <strong style={{ color: "var(--text-1)" }}>linha</strong> quando enfrentam decks
          contendo a carta da <strong style={{ color: "var(--text-1)" }}>coluna</strong>.
        </p>
        <p>
          Exemplo: célula verde em [Pekka × Goblin Barrel] indica que decks com Pekka
          tendem a vencer decks com Goblin Barrel acima da média.
        </p>
      </div>
    </div>
  );
}
