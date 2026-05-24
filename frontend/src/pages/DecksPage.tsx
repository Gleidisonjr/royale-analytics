import { useQuery } from "@tanstack/react-query";
import { Zap, TrendingUp, Layers } from "lucide-react";
import { decksApi } from "../lib/api";
import { RarityBadge } from "../components/ui/RarityBadge";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";

function ElixirDot({ cost }: { cost: number }) {
  return (
    <span
      className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center flex-shrink-0"
      style={{
        background: "linear-gradient(135deg, #7c3aed, #a855f7)",
        color: "#e9d5ff",
        boxShadow: "0 0 6px rgba(168,85,247,0.4)",
      }}
    >
      {cost}
    </span>
  );
}

function archetypeLabel(avgElixir: number): { label: string; color: string; bg: string } {
  if (avgElixir < 3.5)
    return { label: "Ciclo",    color: "text-blue-300",   bg: "bg-blue-900/40 border-blue-700/40"  };
  if (avgElixir <= 4.0)
    return { label: "Beatdown", color: "text-orange-300", bg: "bg-orange-900/40 border-orange-700/40" };
  return   { label: "Controle", color: "text-purple-300", bg: "bg-purple-900/40 border-purple-700/40" };
}

function liftColor(lift: number): string {
  if (lift >= 1.05) return "text-[#f5a623] font-bold";
  if (lift >= 1.02) return "text-[#3fb950]";
  return "text-slate-400";
}

function liftBg(lift: number): string {
  if (lift >= 1.05) return "bg-amber-900/30 border border-amber-700/30";
  if (lift >= 1.02) return "bg-green-900/30 border border-green-700/30";
  return "";
}

export function DecksPage() {
  const { data: decks, isLoading } = useQuery({
    queryKey: ["top-decks"],
    queryFn:  () => decksApi.top({ min_games: 5, limit: 20 }),
  });

  const { data: synergies } = useQuery({
    queryKey: ["synergies"],
    queryFn:  () => decksApi.synergies({ min_games: 200, limit: 20 }),
  });

  return (
    <div className="space-y-6">

      {/* ── Top Decks ──────────────────────────────────────── */}
      <div className="card">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-bold text-white text-base flex items-center gap-2">
              <Layers size={16} className="text-[#f5a623]" />
              Top Decks Mais Jogados
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Decks com maior número de partidas registradas. Custo médio define o arquétipo.
            </p>
          </div>
        </div>

        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="bg-[#21262d] rounded-xl p-4 space-y-3">
                <LoadingSkeleton height={12} width="30%" rounded="md" />
                <div className="flex gap-2">
                  {Array.from({ length: 8 }).map((_, j) => (
                    <LoadingSkeleton key={j} height={44} width={44} rounded="md" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {decks?.map((deck, i) => {
            const archetype = archetypeLabel(deck.avg_elixir);
            const isTop3 = i < 3;
            return (
              <div
                key={deck.deck_key}
                className={`relative rounded-xl p-4 transition-all duration-300 group ${
                  isTop3
                    ? "bg-gradient-to-r from-[#21262d] to-[#1c2128] border border-[#30363d]"
                    : "bg-[#21262d]/60 border border-[#30363d]/60"
                } hover:border-[#f5a623]/30 hover:shadow-[0_0_20px_rgba(245,166,35,0.07)]`}
              >
                {/* Gradient border top for top 3 */}
                {isTop3 && (
                  <div
                    className="absolute top-0 left-0 right-0 h-[1px] rounded-t-xl"
                    style={{ background: `linear-gradient(90deg, transparent, ${["#f5a623","#94a3b8","#cd7f32"][i]}66, transparent)` }}
                  />
                )}

                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    {/* Rank badge */}
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                        i === 0 ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30"
                        : i === 1 ? "bg-slate-400/20 text-slate-300 border border-slate-500/30"
                        : i === 2 ? "bg-amber-700/20 text-amber-600 border border-amber-700/30"
                        : "bg-[#161b22] text-slate-500 border border-[#30363d]/40"
                      }`}
                    >
                      {i + 1}
                    </span>
                    {/* Archetype badge */}
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${archetype.bg} ${archetype.color}`}>
                      {archetype.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1 text-slate-400">
                      <Zap size={11} className="text-purple-400" />
                      {deck.avg_elixir.toFixed(1)}
                    </span>
                    <span className="text-slate-500">{deck.games.toLocaleString()} jogos</span>
                    {/* Win rate pill */}
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        deck.win_rate > 0.52
                          ? "bg-green-900/50 text-green-300 border border-green-700/40"
                          : deck.win_rate > 0.5
                            ? "bg-emerald-900/40 text-emerald-400 border border-emerald-700/30"
                            : "bg-red-900/40 text-red-300 border border-red-700/30"
                      }`}
                    >
                      {(deck.win_rate * 100).toFixed(1)}% WR
                    </span>
                  </div>
                </div>

                {/* Card icons */}
                <div className="flex flex-wrap gap-2">
                  {deck.deck_cards.map(card => (
                    <div
                      key={card.id}
                      className="flex items-center gap-1.5 bg-[#161b22] rounded-lg px-2 py-1.5 border border-[#30363d]/40 hover:border-[#f5a623]/20 transition-colors"
                      title={`${card.name} (${card.elixir} elixir)`}
                    >
                      {card.icon_url
                        ? <img src={card.icon_url} alt={card.name} className="w-7 h-7 object-contain" />
                        : <span className="text-[10px] text-slate-400 w-7 text-center">{card.name.slice(0, 5)}</span>
                      }
                      <ElixirDot cost={card.elixir} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Synergies ──────────────────────────────────────── */}
      {synergies && synergies.length > 0 && (
        <div className="card">
          <div className="mb-4">
            <h2 className="font-bold text-white text-base flex items-center gap-2">
              <TrendingUp size={16} className="text-[#f5a623]" />
              Melhores Sinergias de Cartas
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Pares com maior win rate combinado. Lift &gt; 1.0 = sinergia acima da média global.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-slate-500 uppercase tracking-widest border-b border-[#30363d]">
                  <th className="pb-3 pr-2 w-8">#</th>
                  <th className="pb-3 pr-3">Carta A</th>
                  <th className="pb-3 pr-3">+</th>
                  <th className="pb-3 pr-3">Carta B</th>
                  <th className="pb-3 text-right pr-3">Win Rate</th>
                  <th className="pb-3 text-right pr-3">Lift</th>
                  <th className="pb-3 text-right">Jogos</th>
                </tr>
              </thead>
              <tbody>
                {synergies.map((s, i) => (
                  <tr
                    key={`${s.card_a_id}-${s.card_b_id}`}
                    className={`border-b border-[#30363d]/30 hover:bg-white/[0.025] transition-colors ${
                      i % 2 === 0 ? "" : "bg-white/[0.012]"
                    }`}
                  >
                    <td className="py-2.5 pr-2 text-slate-600 text-xs font-mono">{i + 1}</td>

                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        {s.card_a_icon && (
                          <img src={s.card_a_icon} alt={s.card_a_name} className="w-7 h-7 object-contain" />
                        )}
                        <span className="text-slate-200 text-[13px]">{s.card_a_name}</span>
                      </div>
                    </td>

                    <td className="py-2.5 pr-3 text-slate-600 text-xs">+</td>

                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        {s.card_b_icon && (
                          <img src={s.card_b_icon} alt={s.card_b_name} className="w-7 h-7 object-contain" />
                        )}
                        <span className="text-slate-200 text-[13px]">{s.card_b_name}</span>
                      </div>
                    </td>

                    <td className="py-2.5 text-right pr-3">
                      <span className="text-[#3fb950] font-bold text-[13px] tabular-nums">
                        {(s.win_rate * 100).toFixed(1)}%
                      </span>
                    </td>

                    <td className="py-2.5 text-right pr-3">
                      <span className={`text-[12px] px-2 py-0.5 rounded-md tabular-nums ${liftBg(s.lift)} ${liftColor(s.lift)}`}>
                        {s.lift.toFixed(3)}×
                      </span>
                    </td>

                    <td className="py-2.5 text-right text-slate-500 text-[13px] tabular-nums">
                      {s.games.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
