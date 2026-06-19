import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords, Trophy, Star, TrendingUp } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { playerApi } from "../lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "../components/ui/StatCard";
import { CardImage } from "../components/ui/CardImage";
import { ElixirGem } from "../components/ui/ElixirGem";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

function WinBadge({ won }: { won: boolean }) {
  return (
    <span
      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
      style={won ? { background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" }
                 : { background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" }}
    >
      {won ? "VITÓRIA" : "DERROTA"}
    </span>
  );
}

function BattleRow({ battle }: { battle: { result: string; crowns: number; opponent_crowns: number; trophy_change: number; my_elixir_avg: number; my_deck: { id: string; icon_url: string; name: string; elixir: number }[]; opp_deck?: { id: string; icon_url: string; name: string; elixir: number }[] } }) {
  const won = battle.result === "win";
  const tc  = battle.trophy_change;
  return (
    <div
      className="flex items-start gap-3 px-5 py-3.5 transition-colors"
      style={{ borderBottom: "1px solid var(--border)" }}
      onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
    >
      {/* Result col */}
      <div className="flex flex-col items-center gap-1 flex-shrink-0 w-20 pt-0.5">
        <WinBadge won={won} />
        <span className="font-mono font-bold text-[13px]" style={{ color: won ? "var(--wr-vhigh)" : "var(--wr-vlow)" }}>
          {battle.crowns} — {battle.opponent_crowns}
        </span>
        <span
          className="font-mono text-[11px] font-semibold"
          style={{ color: tc >= 0 ? "var(--wr-vhigh)" : "var(--wr-vlow)" }}
        >
          {tc >= 0 ? "+" : ""}{tc} ðŸ†
        </span>
      </div>

      {/* My deck */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1.5">
          <ElixirGem cost={battle.my_elixir_avg.toFixed(1)} className="text-[11px]" />
          <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-3)" }}>Meu deck</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {battle.my_deck.map((c) => (
            <CardImage key={c.id} iconUrl={c.icon_url} name={c.name} elixir={c.elixir} size="sm" />
          ))}
        </div>
      </div>

      <div className="flex items-center self-center flex-shrink-0 px-1">
        <Swords size={13} style={{ color: "var(--text-3)" }} />
      </div>

      {/* Opponent deck */}
      <div className="flex-1 min-w-0 text-right">
        <p className="text-[10px] uppercase tracking-wider mb-1.5" style={{ color: "var(--text-3)" }}>Adversário</p>
        <div className="flex flex-wrap gap-1 justify-end">
          {battle.opp_deck?.map((c) => (
            <CardImage key={c.id} iconUrl={c.icon_url} name={c.name} elixir={c.elixir} size="sm" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PlayerSearch() {
  const [searchParams] = useSearchParams();
  const [tag, setTag]       = useState(() => searchParams.get("tag") ?? "");
  const [search, setSearch] = useState(() => searchParams.get("tag") ?? "");

  const { data, isLoading, error } = useQuery({
    queryKey: ["player", search],
    queryFn:  () => playerApi.get(search),
    enabled:  search.length > 3,
  });

  const { data: archetypeData } = useQuery({
    queryKey:  ["player-archetype", search],
    queryFn:   () => playerApi.archetype(search),
    enabled:   !!search,
    staleTime: 5 * 60 * 1000,
    retry:     false,
  });
  const { data: progression } = useQuery({
    queryKey: ["player-progression", search],
    queryFn:  () => playerApi.progression(search),
    enabled:  search.length > 3,
    staleTime: 5 * 60 * 1000,
  });

  const progressionData = useMemo(() => {
    if (!progression?.available || progression.snapshots.length < 2) return [];
    return progression.snapshots.map(s => ({
      date: new Date(s.collected_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      trophies: s.trophies,
    }));
  }, [progression]);

  useEffect(() => {
    const t = searchParams.get("tag");
    if (t) { setTag(t); setSearch(t.replace("#", "")); }
  }, [searchParams]);

  const handleSearch = () => {
    if (tag.trim()) setSearch(tag.trim().replace("#", ""));
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Player Lookup"
        description="Busque o perfil de qualquer jogador pela tag. Dados ao vivo via API Supercell."
      />

      {/* Search bar */}
      <div className="card flex gap-2 items-center py-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
          <input
            value={tag}
            onChange={e => setTag(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
            placeholder="Tag do jogador — ex: #ABC123"
            className="input pl-9"
          />
        </div>
        <button onClick={handleSearch} className="btn-primary flex-shrink-0">
          <Search size={13} /> Buscar
        </button>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-2xl w-full" />
          <Skeleton className="h-40 rounded-2xl w-full" />
          <Skeleton className="h-52 rounded-2xl w-full" />
        </div>
      )}

      {error && (
        <div className="card text-sm" style={{ borderColor: "#fecaca", color: "var(--wr-vlow)", background: "#fef2f2" }}>
          Jogador não encontrado. Verifique a tag e tente novamente.
        </div>
      )}

      {data && (
        <div className="space-y-4">
          {/* Profile header */}
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)", borderTopWidth: 4, borderTopColor: "var(--purple)" }}>
            {/* Top banner */}
            <div className="px-5 py-4" style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h1 className="text-2xl font-bold" style={{ color: "var(--text-1)" }}>{data.name}</h1>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[12px] font-mono" style={{ color: "var(--text-3)" }}>{data.tag}</span>
                    <span style={{ color: "var(--border-hi)" }}>·</span>
                    <span className="text-[12px]" style={{ color: "var(--text-2)" }}>Nível {data.level}</span>
                    {archetypeData && archetypeData.archetype !== "Indefinido" && (
                      <>
                        <span style={{ color: "var(--border-hi)" }}>·</span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold text-white"
                          style={{ background: archetypeData.color }}>
                          {archetypeData.archetype}
                        </span>
                        <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                          {archetypeData.avg_elixir?.toFixed(1)} elixir · {archetypeData.battles} batalhas
                        </span>
                      </>
                    )}
                    {data.clan && (
                      <>
                        <span style={{ color: "var(--border-hi)" }}>·</span>
                        <span className="text-[12px] font-semibold" style={{ color: "var(--purple)" }}>
                          âš"ï¸ {data.clan.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1.5 justify-end">
                    <Trophy size={20} style={{ color: "var(--gold)" }} />
                    <span className="text-3xl font-bold tabular-nums" style={{ color: "var(--gold)" }}>
                      {data.trophies.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>
                    Máx: {data.best_trophies.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Win rate bar */}
            <div className="px-5 py-3 flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-semibold flex-shrink-0" style={{ color: "var(--text-3)" }}>
                  Ladder WR
                </span>
                <div className="flex-1 h-2 rounded-full" style={{ background: "var(--border)" }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${data.ladder_summary.win_rate * 100}%`,
                      background: data.ladder_summary.win_rate >= 0.5 ? "var(--wr-vhigh)" : "var(--wr-vlow)",
                    }}
                  />
                </div>
                <span className="text-[15px] font-bold tabular-nums flex-shrink-0"
                  style={{ color: data.ladder_summary.win_rate >= 0.5 ? "var(--wr-vhigh)" : "var(--wr-vlow)" }}>
                  {(data.ladder_summary.win_rate * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center gap-4 text-[12px] flex-shrink-0">
                <span style={{ color: "var(--wr-vhigh)" }}><strong>{data.ladder_summary.wins}</strong> V</span>
                <span style={{ color: "var(--text-3)" }}>{data.ladder_summary.total} batalhas</span>
                <span style={{ color: "var(--wr-vlow)" }}><strong>{data.ladder_summary.losses}</strong> D</span>
              </div>
            </div>
          </div>

          {/* Global stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Win Rate global" value={`${(data.win_rate * 100).toFixed(1)}%`} accent="green" />
            <StatCard label="Vitórias"         value={data.wins.toLocaleString()}              accent="purple" />
            <StatCard label="Derrotas"         value={data.losses.toLocaleString()}             accent="red" />
            <StatCard label="3-Coroas"         value={data.three_crown_wins.toLocaleString()}  accent="gold" />
          </div>

          {/* Trophy progression */}
          {progressionData.length >= 2 && (
            <div className="card">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp size={15} style={{ color: "var(--gold)" }} />
                <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>
                  Evolução de Troféus
                </h2>
                <span className="text-[11px] ml-auto" style={{ color: "var(--text-3)" }}>
                  {progressionData.length} snapshots
                </span>
              </div>
              <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
                Histórico coletado da conta — pontos no tempo em que o jogador foi visitado pelo crawler.
              </p>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={progressionData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trophyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="var(--gold)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--gold)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" stroke="#e2e8f0" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis
                    stroke="#e2e8f0"
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    tickFormatter={v => (v as number).toLocaleString()}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip
                    contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10 }}
                    formatter={(v: unknown) => [(v as number).toLocaleString(), "Troféus"]}
                  />
                  <Area
                    type="monotone" dataKey="trophies" name="Troféus"
                    stroke="var(--gold)" strokeWidth={2.5}
                    fill="url(#trophyGrad)"
                    dot={{ fill: "var(--gold)", r: 3 }} activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Most used cards */}
          <div className="card">
            <h2 className="font-bold text-[14px] mb-4" style={{ color: "var(--text-1)" }}>Cartas mais usadas</h2>
            <div className="flex flex-wrap gap-2">
              {data.top_cards_used.map((card: { id: string; icon_url: string; name: string; elixir?: number; uses: number; global_wr?: number }) => (
                <div
                  key={card.id}
                  className="flex flex-col items-center gap-1 w-16 p-2 rounded-lg transition-all cursor-default"
                  style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--purple)"; e.currentTarget.style.background = "var(--purple-light)"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--border)"; e.currentTarget.style.background = "var(--surface-2)"; }}
                >
                  <CardImage iconUrl={card.icon_url} name={card.name} size="md" showTooltip={false} />
                  <p className="text-[9px] text-center leading-tight font-medium line-clamp-2" style={{ color: "var(--text-2)" }}>
                    {card.name}
                  </p>
                  <span className="text-[9px]" style={{ color: "var(--text-3)" }}>{card.uses}× usada</span>
                  {card.global_wr != null && (
                    <WinRateCell wr={card.global_wr} />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Recent battles */}
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
            <div className="flex items-center justify-between px-5 py-3.5" style={{ borderBottom: "1px solid var(--border)" }}>
              <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>Batalhas recentes</h2>
              <div className="flex items-center gap-1.5">
                <Star size={12} style={{ color: "var(--text-3)" }} />
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  {data.ladder_summary.total} batalhas no dataset
                </span>
              </div>
            </div>
            <div>
              {data.recent_battles.slice(0, 10).map((b: Parameters<typeof BattleRow>[0]["battle"], i: number) => (
                <BattleRow key={i} battle={b} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


