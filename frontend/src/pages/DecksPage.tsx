import { useQuery } from "@tanstack/react-query";
import { Zap, TrendingUp, Layers, Copy, Check } from "lucide-react";
import { useState } from "react";
import { decksApi } from "../lib/api";
import { LoadingSkeleton } from "../components/ui/LoadingSkeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { CardImage, DeckRow } from "../components/ui/CardImage";
import { ElixirGem } from "../components/ui/ElixirGem";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

function CopyDeckButton({ deckKey }: { deckKey: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(deckKey).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button
      onClick={copy}
      title="Copiar chave do deck"
      className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all"
      style={{ background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--purple)"; e.currentTarget.style.color = "var(--purple)"; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.color = "var(--text-2)"; }}
    >
      {copied ? <Check size={11} style={{ color: "var(--green)" }} /> : <Copy size={11} />}
      {copied ? "Copiado!" : "Copiar"}
    </button>
  );
}

function archetypeStyle(avgElixir: number): { label: string; style: React.CSSProperties } {
  if (avgElixir < 3.5)  return { label: "Ciclo",    style: { background: "var(--blue-light)",   color: "var(--blue)",   border: "1px solid #bfdbfe" } };
  if (avgElixir <= 4.0) return { label: "Beatdown",  style: { background: "#fff7ed",             color: "#c2410c",       border: "1px solid #fed7aa" } };
  return                       { label: "Controle",  style: { background: "var(--purple-light)",  color: "var(--purple)", border: "1px solid #ddd6fe" } };
}

const RANK_STYLE: Record<number, React.CSSProperties> = {
  0: { background: "#fffbeb", color: "#d97706", border: "1px solid #fde68a" },
  1: { background: "#f8fafc", color: "#64748b", border: "1px solid #e2e8f0" },
  2: { background: "#fff7ed", color: "#c2410c", border: "1px solid #fed7aa" },
};

export function DecksPage() {
  const [archetypeFilter, setArchetypeFilter] = useState<string>("Todos");

  const { data: decks, isLoading } = useQuery({
    queryKey: ["top-decks"],
    queryFn:  () => decksApi.top({ min_games: 5, limit: 20 }),
  });

  const { data: synergies } = useQuery({
    queryKey: ["synergies"],
    queryFn:  () => decksApi.synergies({ min_games: 200, limit: 20 }),
  });

  const filtered = decks?.filter(d => {
    if (archetypeFilter === "Todos") return true;
    return archetypeStyle(d.avg_elixir).label === archetypeFilter;
  }) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Top Decks Meta"
        description="Decks com maior win rate no dataset. Custo médio de elixir define o arquétipo."
      />

      {/* Archetype filter */}
      <div className="card flex flex-wrap items-center gap-2 py-3">
        <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
          Arquétipo
        </span>
        {["Todos", "Ciclo", "Beatdown", "Controle"].map(a => (
          <button
            key={a}
            onClick={() => setArchetypeFilter(a)}
            className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
            style={archetypeFilter === a
              ? { background: "var(--purple)", color: "#fff", boxShadow: "0 1px 3px rgba(124,58,237,0.3)" }
              : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }
            }
          >
            {a}
          </button>
        ))}
      </div>

      {/* Top Decks */}
      <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
        <div className="flex items-center gap-2 px-5 py-4" style={{ borderBottom: "1px solid var(--border)" }}>
          <Layers size={16} style={{ color: "var(--purple)" }} />
          <div>
            <h2 className="font-bold text-[15px]" style={{ color: "var(--text-1)" }}>Top Decks</h2>
            <p className="text-[12px]" style={{ color: "var(--text-3)" }}>Decks com mais partidas registradas</p>
          </div>
        </div>

        {isLoading && (
          <div className="p-5 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl p-4 space-y-3" style={{ background: "var(--surface-2)" }}>
                <LoadingSkeleton height={12} width="30%" />
                <div className="flex gap-2">
                  {Array.from({ length: 8 }).map((_, j) => <LoadingSkeleton key={j} height={44} width={44} />)}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="divide-y" style={{ borderColor: "var(--border)" }}>
          {!isLoading && filtered.length === 0 && (
            <div className="p-6"><EmptyState /></div>
          )}
          {filtered.map((deck, i) => {
            const arch   = archetypeStyle(deck.avg_elixir);
            const isTop3 = i < 3;
            return (
              <div
                key={deck.deck_key}
                className="px-5 py-4 transition-colors"
                style={{ borderLeft: isTop3 ? "3px solid var(--purple)" : "3px solid transparent" }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                onMouseLeave={e => (e.currentTarget.style.background = "")}
              >
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0"
                      style={RANK_STYLE[i] ?? { background: "var(--surface-3)", color: "var(--text-3)", border: "1px solid var(--border)" }}
                    >
                      {i + 1}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={arch.style}>
                      {arch.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <ElixirGem cost={deck.avg_elixir.toFixed(1)} />
                    <span className="text-[12px]" style={{ color: "var(--text-3)" }}>
                      {deck.games.toLocaleString()} jogos
                    </span>
                    <WinRateCell wr={deck.win_rate} showBar />
                    <CopyDeckButton deckKey={deck.deck_key} />
                  </div>
                </div>

                <DeckRow cards={deck.deck_cards} size="md" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Synergies */}
      {synergies && synergies.length > 0 && (
        <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="flex items-center gap-2 px-5 py-4" style={{ borderBottom: "1px solid var(--border)" }}>
            <TrendingUp size={16} style={{ color: "var(--purple)" }} />
            <div>
              <h2 className="font-bold text-[15px]" style={{ color: "var(--text-1)" }}>Melhores Sinergias</h2>
              <p className="text-[12px]" style={{ color: "var(--text-3)" }}>
                Pares com maior win rate combinado. Lift &gt; 1.0 = acima da média global.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr
                  className="text-left text-[10px] uppercase tracking-widest"
                  style={{ color: "var(--text-3)", borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}
                >
                  <th className="py-3 px-5 w-8 font-semibold">#</th>
                  <th className="py-3 pr-4 font-semibold">Carta A</th>
                  <th className="py-3 pr-4 font-semibold text-center w-6">+</th>
                  <th className="py-3 pr-4 font-semibold">Carta B</th>
                  <th className="py-3 pr-4 font-semibold text-right">Win Rate</th>
                  <th className="py-3 pr-4 font-semibold text-right">Lift</th>
                  <th className="py-3 pr-5 font-semibold text-right">Jogos</th>
                </tr>
              </thead>
              <tbody>
                {synergies.map((s, i) => (
                  <tr
                    key={`${s.card_a_id}-${s.card_b_id}`}
                    className="transition-colors"
                    style={{ borderBottom: "1px solid var(--border)" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}
                  >
                    <td className="py-3 px-5 text-[11px] font-mono" style={{ color: "var(--text-3)" }}>{i + 1}</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2">
                        {s.card_a_icon && <CardImage iconUrl={s.card_a_icon} name={s.card_a_name} size="sm" showTooltip={false} />}
                        <span className="text-[13px]" style={{ color: "var(--text-1)" }}>{s.card_a_name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-center text-[12px] font-bold" style={{ color: "var(--text-3)" }}>+</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2">
                        {s.card_b_icon && <CardImage iconUrl={s.card_b_icon} name={s.card_b_name} size="sm" showTooltip={false} />}
                        <span className="text-[13px]" style={{ color: "var(--text-1)" }}>{s.card_b_name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <WinRateCell wr={s.win_rate} />
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <span
                        className="text-[12px] px-2 py-0.5 rounded-lg tabular-nums font-semibold"
                        style={s.lift >= 1.05
                          ? { background: "var(--gold-light)", color: "var(--gold)" }
                          : s.lift >= 1.02
                            ? { background: "var(--green-light)", color: "var(--green)" }
                            : { background: "var(--surface-2)", color: "var(--text-3)" }
                        }
                      >
                        {s.lift.toFixed(3)}×
                      </span>
                    </td>
                    <td className="py-2.5 pr-5 text-right text-[13px] tabular-nums font-mono" style={{ color: "var(--text-2)" }}>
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
