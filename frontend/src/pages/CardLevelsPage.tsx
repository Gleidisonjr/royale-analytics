import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, ResponsiveContainer, Cell,
} from "recharts";
import { metaApi } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";

const RARITY_COLORS: Record<string, string> = {
  common:    "#64748b",
  rare:      "#f59e0b",
  epic:      "#a855f7",
  legendary: "#f97316",
  champion:  "#ef4444",
};

function levelColor(level: number): string {
  if (level >= 14) return "var(--gold)";
  if (level >= 11) return "var(--green)";
  if (level >= 8)  return "var(--purple)";
  return "#94a3b8";
}

export function CardLevelsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch]         = useState("");

  const { data: cards } = useQuery({
    queryKey: ["cards-all"],
    queryFn:  () => metaApi.cards({ limit: 500 }),
    staleTime: 10 * 60 * 1000,
  });

  const { data: collection, isLoading: loadingColl } = useQuery({
    queryKey: ["collection-dist", selectedId],
    queryFn:  () => metaApi.collectionDist(selectedId ?? undefined),
    enabled:  !!selectedId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: winRates, isLoading: loadingWR } = useQuery({
    queryKey: ["levels-cards", selectedId],
    queryFn:  () => metaApi.levelsCards({ card_id: selectedId ?? undefined, min_games: 30 }),
    enabled:  !!selectedId,
    staleTime: 5 * 60 * 1000,
  });

  const filteredCards = useMemo(() => {
    if (!cards) return [];
    if (!search.trim()) return cards;
    const q = search.toLowerCase();
    return cards.filter(c => c.card_name.toLowerCase().includes(q));
  }, [cards, search]);

  const selectedCard = useMemo(
    () => cards?.find(c => c.card_id === selectedId) ?? null,
    [cards, selectedId],
  );

  const distData = useMemo(() => {
    if (!collection?.available || !collection.data?.length) return [];
    return Array.from({ length: 16 }, (_, i) => {
      const level = i + 1;
      const entry = collection.data.find(d => d.card_level === level);
      return { level, count: entry?.count ?? 0, pct: entry ? +(entry.pct * 100).toFixed(1) : 0 };
    }).filter(d => d.count > 0);
  }, [collection]);

  const wrData = useMemo(() => {
    if (!winRates?.available || !winRates.data?.length) return [];
    return winRates.data.map(d => ({
      level: d.card_level,
      wr:    +(d.win_rate * 100).toFixed(1),
      games: d.games_played,
    }));
  }, [winRates]);

  const totalPlayers = distData.reduce((s, d) => s + d.count, 0);
  const avgLevel     = totalPlayers > 0
    ? (distData.reduce((s, d) => s + d.level * d.count, 0) / totalPlayers).toFixed(1)
    : "—";
  const maxedEntry   = distData.find(d => d.level >= 14);
  const maxedPct     = maxedEntry ? `${maxedEntry.pct}%` : "0%";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Card Levels"
        description="Distribuição de níveis da coleção dos jogadores e win rate por nível de carta nas batalhas."
      />

      {/* â"€â"€ Card picker â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€ */}
      <div className="card">
        <h2 className="font-bold text-[15px] mb-3" style={{ color: "var(--text-1)" }}>
          Selecionar Carta
        </h2>
        <input
          type="text"
          placeholder="Buscar carta..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full rounded-lg px-3 py-2 text-[13px] mb-3 outline-none focus:ring-2"
          style={{
            border: "1px solid var(--border)",
            background: "var(--surface-2)",
            color: "var(--text-1)",
          }}
        />
        <div
          className="grid gap-1.5 overflow-y-auto"
          style={{
            gridTemplateColumns: "repeat(auto-fill, minmax(60px, 1fr))",
            maxHeight: 240,
          }}
        >
          {(filteredCards.length ? filteredCards : cards ?? []).map(card => {
            const active = selectedId === card.card_id;
            return (
              <button
                key={card.card_id}
                onClick={() => { setSelectedId(card.card_id); setSearch(""); }}
                title={card.card_name}
                className="flex flex-col items-center gap-0.5 p-1.5 rounded-lg transition-all"
                style={{
                  border:     `2px solid ${active ? "var(--purple)" : "transparent"}`,
                  background: active ? "var(--purple-light)" : "transparent",
                }}
                onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "var(--surface-2)"; }}
                onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              >
                <img src={card.icon_url} alt={card.card_name} className="w-9 h-9 object-contain" />
                <span
                  className="text-[9px] text-center leading-tight w-full"
                  style={{ color: active ? "var(--purple)" : "var(--text-3)" }}
                >
                  {card.card_name.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* â"€â"€ Selected card view â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€ */}
      {selectedCard ? (
        <>
          {/* Card header */}
          <div className="card flex flex-wrap items-center gap-4">
            <img src={selectedCard.icon_url} alt={selectedCard.card_name} className="w-16 h-16 object-contain flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-xl" style={{ color: "var(--text-1)" }}>
                {selectedCard.card_name}
              </h2>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize"
                  style={{
                    background: (RARITY_COLORS[selectedCard.rarity] ?? "#64748b") + "22",
                    color:       RARITY_COLORS[selectedCard.rarity] ?? "#64748b",
                  }}
                >
                  {selectedCard.rarity}
                </span>
                <span className="text-[12px]" style={{ color: "var(--text-3)" }}>
                  {selectedCard.elixir} elixir
                </span>
                <span className="text-[12px]" style={{ color: "var(--text-3)" }}>
                  WR global: {(selectedCard.win_rate * 100).toFixed(1)}%
                </span>
              </div>
            </div>
            {totalPlayers > 0 && (
              <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
                <StatCard label="Jogadores"   value={totalPlayers.toLocaleString()} accent="purple"   />
                <StatCard label="Nível médio" value={avgLevel}                      accent="gold"   />
                <StatCard label="% Maxadas"   value={maxedPct}                      accent="green"  />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* â"€â"€ Ownership distribution â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€ */}
            <div className="card">
              <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
                Distribuição na Coleção
              </h2>
              <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
                % de jogadores que possuem a carta em cada nível.
              </p>
              {loadingColl ? (
                <div className="h-52 flex flex-col justify-end gap-1 px-2 pb-2">
                  {[65,80,55,90,70,45,85,60].map((h,i) => (
                    <div key={i} className="animate-pulse rounded-sm" style={{ height: `${h}%`, background: "var(--border-subtle, #ffffff18)" }} />
                  ))}
                </div>
              ) : !collection?.available ? (
                <div className="h-52 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
                  Dados de coleção indisponíveis
                </div>
              ) : distData.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
                  Sem dados para esta carta
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={distData} margin={{ top: 4, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="level"
                      stroke="#e2e8f0"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      label={{ value: "Nível", position: "insideBottom", offset: -16, fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#e2e8f0"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      tickFormatter={v => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                      formatter={(v: unknown, name: unknown) =>
                        [(name as string) === "pct" ? `${v}%` : (v as number).toLocaleString(), (name as string) === "pct" ? "% jogadores" : "Jogadores"]
                      }
                      labelFormatter={l => `Nível ${l}`}
                    />
                    <Bar dataKey="pct" name="pct" radius={[4, 4, 0, 0]}>
                      {distData.map(d => (
                        <Cell key={d.level} fill={levelColor(d.level)} fillOpacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* â"€â"€ Win rate by level â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€ */}
            <div className="card">
              <h2 className="font-bold text-[15px] mb-1" style={{ color: "var(--text-1)" }}>
                Win Rate por Nível
              </h2>
              <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
                Win rate médio quando a carta é jogada em cada nível.
              </p>
              {loadingWR ? (
                <div className="h-52 flex items-end gap-1 px-2 pb-2">
                  {[50,75,90,60,85,40,70,55].map((h,i) => (
                    <div key={i} className="flex-1 animate-pulse rounded-sm" style={{ height: `${h}%`, background: "var(--border-subtle, #ffffff18)" }} />
                  ))}
                </div>
              ) : !winRates?.available ? (
                <div className="h-52 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
                  Dados de nível de batalha indisponíveis
                </div>
              ) : wrData.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-sm" style={{ color: "var(--text-3)" }}>
                  Sem partidas suficientes com dados de nível
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={wrData} margin={{ top: 4, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="level"
                      stroke="#e2e8f0"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      label={{ value: "Nível", position: "insideBottom", offset: -16, fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#e2e8f0"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      tickFormatter={v => `${v}%`}
                      domain={[30, 70]}
                    />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                      formatter={(v: unknown) => [`${v}%`, "Win Rate"]}
                      labelFormatter={l => `Nível ${l}`}
                    />
                    <ReferenceLine
                      y={50} stroke="#c7d2e4" strokeDasharray="4 2"
                      label={{ value: "50%", fill: "#94a3b8", fontSize: 10, position: "right" }}
                    />
                    <Line
                      type="monotone" dataKey="wr" name="Win Rate"
                      stroke="var(--purple)" strokeWidth={2.5}
                      dot={{ fill: "var(--purple)", r: 4 }} activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* â"€â"€ Level legend â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€ */}
          <div className="card">
            <div className="flex flex-wrap gap-4 text-[12px]" style={{ color: "var(--text-3)" }}>
              {[
                { color: "#94a3b8",        label: "Nível 1–7 (baixo)" },
                { color: "var(--purple)",  label: "Nível 8–10 (médio)" },
                { color: "var(--green)",   label: "Nível 11–13 (alto)" },
                { color: "var(--gold)",    label: "Nível 14+ (máximo)" },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: color }} />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="card text-center py-14" style={{ color: "var(--text-3)" }}>
          <p className="text-[15px] font-medium" style={{ color: "var(--text-2)" }}>
            Selecione uma carta para visualizar
          </p>
          <p className="text-[12px] mt-1">
            Distribuição de níveis da coleção + win rate por nível.
          </p>
        </div>
      )}
    </div>
  );
}

