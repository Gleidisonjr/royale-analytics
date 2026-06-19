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
                    {data.arena?.name && (
                      <>
                        <span style={{ color: "var(--border-hi)" }}>·</span>
                        <span className="text-[12px]" style={{ color: "var(--text-2)" }}>{data.arena.name}</span>
                      </>
                    )}
                    {data.clan && (
                      <>
                        <span style={{ color: "var(--border-hi)" }}>·</span>
                        <span className="text-[12px] font-semibold" style={{ color: "var(--purple)" }}>
                          {data.clan.name}
                        </span>
                        {data.clan.role && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full"
                            style={{ background: "var(--purple-light)", color: "var(--purple)" }}>
                            {data.clan.role === "coLeader" ? "Co-líder"
                              : data.clan.role === "leader" ? "Líder"
                              : data.clan.role === "elder" ? "Ancião"
                              : "Membro"}
                          </span>
                        )}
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

          {/* Extended stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Melhor challenge"  value={`${data.challenge_max_wins ?? 0} wins`}           accent="purple" />
            <StatCard label="Cards de challenge" value={(data.challenge_cards_won ?? 0).toLocaleString()} accent="green" />
            <StatCard label="Doações totais"     value={(data.total_donations ?? 0).toLocaleString()}     accent="gold" />
            <StatCard label="Cards no máx"       value={`${data.cards_maxed ?? 0} / ${data.cards_owned ?? 0}`} accent="green" />
          </div>

          {/* Current deck */}
          {data.current_deck && data.current_deck.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>Deck atual</h2>
                <span className="text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded-lg"
                  style={{ background: "rgba(139,92,246,0.1)", color: "var(--purple)" }}>
                  {(data.current_deck.reduce((s, c) => s + (c.elixir || 0), 0) / 8).toFixed(1)} elixir
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {data.current_deck.map((card, i) => (
                  <div key={`deck-${card.id}-${i}`} className="flex flex-col items-center gap-1">
                    {card.icon_url
                      ? <img src={card.icon_url} alt={card.name} className="w-12 h-12 object-contain rounded-lg"
                          style={{ border: "2px solid var(--border)" }} />
                      : <div className="w-12 h-12 rounded-lg" style={{ background: "var(--surface-3)" }} />
                    }
                    <span className="text-[9px] text-center leading-tight font-medium w-full"
                      style={{ color: "var(--text-2)" }}>{card.name}</span>
                    <span className="text-[10px] font-bold tabular-nums"
                      style={{ color: card.level >= card.max_level ? "#f59e0b" : "var(--text-3)" }}>
                      Nv {card.level}
                    </span>
                  </div>
                ))}
              </div>
              {data.favourite_card && (
                <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
                  <span className="text-[11px]" style={{ color: "var(--text-3)" }}>Carta favorita:</span>
                  {data.favourite_card.icon_url && (
                    <img src={data.favourite_card.icon_url} alt={data.favourite_card.name}
                      className="w-7 h-7 object-contain rounded" />
                  )}
                  <span className="text-[12px] font-semibold" style={{ color: "var(--text-1)" }}>
                    {data.favourite_card.name}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* League stats */}
          {data.league_stats && (data.league_stats.current_season || data.league_stats.best_season) && (
            <div className="card">
              <h2 className="font-bold text-[14px] mb-3" style={{ color: "var(--text-1)" }}>Temporadas</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: "Temporada atual", s: data.league_stats.current_season },
                  { label: "Temporada anterior", s: data.league_stats.previous_season },
                  { label: "Melhor temporada", s: data.league_stats.best_season },
                ].filter(x => x.s).map(({ label, s }) => (
                  <div key={label} className="rounded-xl p-3 text-center"
                    style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                    <p className="text-[11px] mb-1" style={{ color: "var(--text-3)" }}>{label}</p>
                    <p className="text-2xl font-bold tabular-nums" style={{ color: "var(--gold)" }}>
                      {s!.trophies?.toLocaleString() ?? s!.best_trophies?.toLocaleString() ?? "—"}
                    </p>
                    {s!.rank && (
                      <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>
                        Rank #{s!.rank.toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Badges */}
          {data.badges && data.badges.length > 0 && (
            <div className="card">
              <h2 className="font-bold text-[14px] mb-3" style={{ color: "var(--text-1)" }}>
                Badges ({data.badges.length})
              </h2>
              <div className="flex flex-wrap gap-3">
                {data.badges.map((badge, i) => (
                  <div key={i} className="group relative flex flex-col items-center gap-1 w-14">
                    {badge.icon_url
                      ? <img src={badge.icon_url} alt={badge.name} className="w-12 h-12 object-contain" />
                      : <div className="w-12 h-12 rounded-lg" style={{ background: "var(--surface-3)" }} />
                    }
                    {badge.level != null && (
                      <span className="text-[9px] font-bold tabular-nums"
                        style={{ color: badge.level >= (badge.max_level ?? 99) ? "#f59e0b" : "var(--text-3)" }}>
                        {badge.level}{badge.max_level ? `/${badge.max_level}` : ""}
                      </span>
                    )}
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 pointer-events-none
                      opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      <div className="rounded-lg px-2 py-1 text-[10px] shadow-lg"
                        style={{ background: "var(--surface-1)", border: "1px solid var(--border)", color: "var(--text-1)" }}>
                        {badge.name.replace(/([A-Z])/g, " $1").trim()}
                        {badge.progress != null && badge.target != null && (
                          <span style={{ color: "var(--text-3)" }}> {badge.progress}/{badge.target}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Card collection */}
          {data.card_collection && data.card_collection.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-[14px]" style={{ color: "var(--text-1)" }}>
                  Coleção de cartas
                </h2>
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  {data.cards_maxed} no máx · {data.cards_owned} cartas
                </span>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5">
                {data.card_collection.slice(0, 48).map((card, i) => {
                  const isMaxed = card.level >= card.max_level;
                  return (
                    <div key={`col-${card.id}-${i}`} className="group relative flex flex-col items-center gap-0.5">
                      <div className="relative">
                        {card.icon_url
                          ? <img src={card.icon_url} alt={card.name}
                              className="w-10 h-10 object-contain rounded-md"
                              style={{ border: `2px solid ${isMaxed ? "#f59e0b" : "var(--border)"}`,
                                       opacity: card.count === 0 ? 0.35 : 1 }} />
                          : <div className="w-10 h-10 rounded-md" style={{ background: "var(--surface-3)" }} />
                        }
                        <span className="absolute -bottom-1 -right-1 text-[8px] font-bold px-1 rounded"
                          style={{ background: isMaxed ? "#f59e0b" : "var(--surface-1)",
                                   color: isMaxed ? "#fff" : "var(--text-2)",
                                   border: "1px solid var(--border)" }}>
                          {card.level}
                        </span>
                      </div>
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-10 pointer-events-none
                        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        <div className="rounded-lg px-2 py-1.5 text-[10px] shadow-lg space-y-0.5"
                          style={{ background: "var(--surface-1)", border: "1px solid var(--border)", color: "var(--text-1)" }}>
                          <div className="font-semibold">{card.name}</div>
                          <div style={{ color: "var(--text-3)" }}>
                            Nv {card.level}/{card.max_level} · {card.count.toLocaleString()} cópias
                          </div>
                          {card.rarity && <div style={{ color: "var(--text-3)" }}>{card.rarity}</div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {data.card_collection.length > 48 && (
                <p className="text-[11px] mt-3 text-center" style={{ color: "var(--text-3)" }}>
                  +{data.card_collection.length - 48} cartas não exibidas
                </p>
              )}
            </div>
          )}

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


