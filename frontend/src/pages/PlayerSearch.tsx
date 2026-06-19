import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords, Trophy, TrendingUp, Shield, Zap, Crown } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { playerApi, PlayerCard } from "../lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { ElixirGem } from "../components/ui/ElixirGem";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

// ─── Clash Royale rarity system ──────────────────────────────────────────────

const RARITY_STYLE: Record<string, { border: string; glow: string; label: string }> = {
  common:    { border: "#9aa0a8", glow: "rgba(154,160,168,0.4)", label: "#d1d5db" },
  rare:      { border: "#4a9de6", glow: "rgba(74,157,230,0.45)", label: "#93c5fd" },
  epic:      { border: "#a855f7", glow: "rgba(168,85,247,0.45)", label: "#d8b4fe" },
  legendary: { border: "#f59e0b", glow: "rgba(245,158,11,0.5)",  label: "#fcd34d" },
  champion:  { border: "#ec4899", glow: "rgba(236,72,153,0.5)",  label: "#f9a8d4" },
};

function rarityStyle(rarity: string) {
  return RARITY_STYLE[rarity.toLowerCase()] ?? RARITY_STYLE.common;
}

// Supercell API stores Common cards with a +2 offset (stored max 16 = display max 14)
function getDisplayLevel(level: number, maxLevel: number): number {
  return maxLevel >= 15 ? level - 2 : level;
}
function getDisplayMaxLevel(maxLevel: number): number {
  return maxLevel >= 15 ? 14 : maxLevel;
}

function StarLevel({ stars }: { stars: number }) {
  if (!stars) return null;
  return (
    <span className="text-[9px] leading-none" style={{ color: "#f59e0b", letterSpacing: "-1px" }}>
      {"★".repeat(stars)}
    </span>
  );
}

// ─── Card component (deck + collection) ──────────────────────────────────────

function CRCard({ card, size = "md" }: { card: PlayerCard; size?: "sm" | "md" | "lg" }) {
  const rs = rarityStyle(card.rarity);
  const displayLevel    = getDisplayLevel(card.level, card.max_level);
  const displayMaxLevel = getDisplayMaxLevel(card.max_level);
  const isMaxed = displayLevel >= displayMaxLevel;
  const dim   = size === "lg" ? 64 : size === "md" ? 52 : 40;
  const lvSz  = size === "sm" ? "text-[8px]" : "text-[10px]";

  return (
    <div className="group relative flex flex-col items-center gap-0.5">
      <div className="relative" style={{ width: dim, height: dim }}>
        {card.icon_url
          ? <img
              src={card.icon_url}
              alt={card.name}
              className="object-contain rounded-lg w-full h-full"
              style={{
                border: `2px solid ${isMaxed ? "#f59e0b" : rs.border}`,
                boxShadow: isMaxed ? `0 0 8px ${rs.glow}` : undefined,
                opacity: card.count === 0 && card.level === 0 ? 0.4 : 1,
              }}
            />
          : <div className="w-full h-full rounded-lg" style={{ background: "var(--surface-3)", border: `2px solid ${rs.border}` }} />
        }
        {/* Level badge */}
        <span
          className={`absolute -bottom-1.5 -right-1 ${lvSz} font-black px-1 py-px rounded leading-none`}
          style={{
            background: isMaxed ? "#f59e0b" : "#1e293b",
            color: isMaxed ? "#fff" : "#e2e8f0",
            border: `1px solid ${isMaxed ? "#b45309" : "#475569"}`,
            minWidth: 16,
            textAlign: "center",
          }}
        >
          {displayLevel}
        </span>
        {/* Star level */}
        {card.star_level > 0 && (
          <span className="absolute -top-1.5 -right-1 text-[8px] leading-none"
            style={{ color: card.star_level === 3 ? "#f59e0b" : card.star_level === 2 ? "#94a3b8" : "#b45309", letterSpacing: "-1px" }}>
            {"★".repeat(card.star_level)}
          </span>
        )}
      </div>

      {/* Tooltip */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 z-20 pointer-events-none
        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
        <div className="rounded-xl px-3 py-2 text-[11px] shadow-xl space-y-1"
          style={{ background: "#0f172a", border: `1px solid ${rs.border}`, color: "#f1f5f9" }}>
          <div className="font-bold text-[12px]">{card.name}</div>
          <div style={{ color: rs.label }}>
            {card.rarity.charAt(0).toUpperCase() + card.rarity.slice(1)}
            {card.elixir > 0 && <span style={{ color: "#c084fc" }}> · {card.elixir} elixir</span>}
          </div>
          <div style={{ color: "#94a3b8" }}>
            Nv {displayLevel}/{displayMaxLevel}
            {card.star_level > 0 && <span style={{ color: "#f59e0b" }}> · {"★".repeat(card.star_level)}</span>}
          </div>
          {card.count > 0 && <div style={{ color: "#64748b" }}>{card.count.toLocaleString("pt-BR")} cópias</div>}
        </div>
      </div>
    </div>
  );
}

// ─── Battle row ───────────────────────────────────────────────────────────────

type BattleData = {
  result: string; crowns: number; opponent_crowns: number;
  trophy_change: number; my_elixir_avg: number;
  my_deck: { id: string; icon_url: string; name: string; elixir: number }[];
  opp_deck?: { id: string; icon_url: string; name: string; elixir: number }[];
};

function WinBadge({ won }: { won: boolean }) {
  return (
    <span className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
      style={won
        ? { background: "#052e16", color: "#4ade80", border: "1px solid #166534" }
        : { background: "#2d0a0a", color: "#f87171", border: "1px solid #7f1d1d" }}>
      {won ? "Vitória" : "Derrota"}
    </span>
  );
}

function SmallCard({ card }: { card: { id: string; icon_url: string; name: string; elixir: number } }) {
  return (
    <div className="group relative">
      {card.icon_url
        ? <img src={card.icon_url} alt={card.name}
            className="w-9 h-9 object-contain rounded-md"
            style={{ border: "1.5px solid #334155" }} />
        : <div className="w-9 h-9 rounded-md" style={{ background: "#1e293b" }} />
      }
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 pointer-events-none
        opacity-0 group-hover:opacity-100 whitespace-nowrap">
        <div className="rounded px-2 py-1 text-[9px]"
          style={{ background: "#0f172a", border: "1px solid #334155", color: "#e2e8f0" }}>
          {card.name}
          {card.elixir > 0 && <span style={{ color: "#c084fc" }}> {card.elixir}</span>}
        </div>
      </div>
    </div>
  );
}

function BattleRow({ battle }: { battle: BattleData }) {
  const won = battle.result === "win";
  const tc  = battle.trophy_change;
  return (
    <div className="flex items-start gap-3 px-4 py-3 transition-colors"
      style={{ borderBottom: "1px solid #1e293b" }}
      onMouseEnter={e => (e.currentTarget.style.background = "#0f1a2e")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>

      <div className="flex flex-col items-center gap-1 flex-shrink-0 w-[72px] pt-0.5">
        <WinBadge won={won} />
        <span className="font-mono font-bold text-[12px]"
          style={{ color: won ? "#4ade80" : "#f87171" }}>
          {battle.crowns}–{battle.opponent_crowns}
        </span>
        <span className="font-mono text-[11px] font-semibold flex items-center gap-0.5"
          style={{ color: tc >= 0 ? "#4ade80" : "#f87171" }}>
          {tc >= 0 ? "+" : ""}{tc}
          <Trophy size={9} style={{ color: "#f59e0b" }} />
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-1.5">
          <ElixirGem cost={battle.my_elixir_avg.toFixed(1)} className="text-[10px]" />
          <span className="text-[9px] uppercase tracking-wider" style={{ color: "#64748b" }}>Meu deck</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {battle.my_deck.map((c) => <SmallCard key={c.id} card={c} />)}
        </div>
      </div>

      <div className="flex items-center self-center px-1">
        <Swords size={12} style={{ color: "#475569" }} />
      </div>

      <div className="flex-1 min-w-0 text-right">
        <p className="text-[9px] uppercase tracking-wider mb-1.5" style={{ color: "#64748b" }}>Adversário</p>
        <div className="flex flex-wrap gap-1 justify-end">
          {battle.opp_deck?.map((c) => <SmallCard key={c.id} card={c} />)}
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function PlayerSearch() {
  const [searchParams] = useSearchParams();
  const [tag, setTag]       = useState(() => searchParams.get("tag") ?? "");
  const [search, setSearch] = useState(() => searchParams.get("tag") ?? "");
  const [showAllCards, setShowAllCards] = useState(false);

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
    if (tag.trim()) { setSearch(tag.trim().replace("#", "")); setShowAllCards(false); }
  };

  const deckElixir = data?.current_deck?.length
    ? (data.current_deck.reduce((s, c) => s + (c.elixir || 0), 0) / data.current_deck.length).toFixed(1)
    : null;

  const visibleCards = showAllCards
    ? (data?.card_collection ?? [])
    : (data?.card_collection?.slice(0, 60) ?? []);

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <PageHeader
        title="Player Lookup"
        description="Perfil completo ao vivo via API Supercell."
      />

      {/* Search */}
      <div className="card flex gap-2 items-center py-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
          <input
            value={tag}
            onChange={e => setTag(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
            placeholder="#TAG do jogador"
            className="input pl-9"
          />
        </div>
        <button onClick={handleSearch} className="btn-primary flex-shrink-0">
          <Search size={13} /> Buscar
        </button>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-36 rounded-2xl w-full" />
          <Skeleton className="h-20 rounded-2xl w-full" />
          <Skeleton className="h-52 rounded-2xl w-full" />
        </div>
      )}

      {error && (
        <div className="rounded-xl px-4 py-3 text-sm"
          style={{ background: "#1a0a0a", border: "1px solid #7f1d1d", color: "#f87171" }}>
          Jogador não encontrado. Verifique a tag e tente novamente.
        </div>
      )}

      {data && (
        <div className="space-y-4">

          {/* ── HEADER ─────────────────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)",
                     border: "1px solid #312e81" }}>

            {/* Top banner */}
            <div className="px-5 py-5">
              <div className="flex items-start gap-4 flex-wrap">
                {/* Avatar / King level */}
                <div className="flex-shrink-0">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
                      style={{ background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
                               border: "2px solid #a78bfa" }}>
                      <Crown size={28} style={{ color: "#fcd34d" }} />
                    </div>
                    <div className="absolute -bottom-2 -right-2 rounded-lg px-2 py-0.5 text-[11px] font-black"
                      style={{ background: "#f59e0b", color: "#0f172a" }}>
                      {data.level}
                    </div>
                  </div>
                </div>

                {/* Name + meta */}
                <div className="flex-1 min-w-0">
                  <h1 className="text-2xl font-black truncate" style={{ color: "#f1f5f9" }}>
                    {data.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="font-mono text-[12px]" style={{ color: "#94a3b8" }}>{data.tag}</span>

                    {data.arena?.name && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ background: "rgba(245,158,11,0.15)", color: "#fcd34d",
                                 border: "1px solid rgba(245,158,11,0.3)" }}>
                        {data.arena.name}
                      </span>
                    )}

                    {data.clan && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ background: "rgba(139,92,246,0.15)", color: "#c4b5fd",
                                 border: "1px solid rgba(139,92,246,0.3)" }}>
                        <Shield size={10} />
                        {data.clan.name}
                        {data.clan.role && (
                          <span className="text-[9px]" style={{ color: "#a78bfa" }}>
                            {" · "}{data.clan.role === "coLeader" ? "Co-líder"
                              : data.clan.role === "leader" ? "Líder"
                              : data.clan.role === "elder" ? "Ancião" : "Membro"}
                          </span>
                        )}
                      </span>
                    )}

                    {archetypeData && archetypeData.archetype !== "Indefinido" && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                        style={{ background: archetypeData.color + "33", color: archetypeData.color,
                                 border: `1px solid ${archetypeData.color}55` }}>
                        {archetypeData.archetype} · {archetypeData.avg_elixir?.toFixed(1)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Trophies */}
                <div className="text-right flex-shrink-0">
                  <div className="flex items-center gap-2 justify-end">
                    <Trophy size={22} style={{ color: "#f59e0b" }} />
                    <span className="text-4xl font-black tabular-nums" style={{ color: "#fcd34d" }}>
                      {data.trophies.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: "#64748b" }}>
                    Máx: {data.best_trophies.toLocaleString()}
                  </p>
                  {data.legendary_trophies > 0 && (
                    <p className="text-[11px]" style={{ color: "#a855f7" }}>
                      {data.legendary_trophies.toLocaleString()} lendários
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Win rate bar */}
            <div className="px-5 py-3 flex items-center gap-4 flex-wrap"
              style={{ borderTop: "1px solid #1e293b" }}>
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="text-[10px] uppercase tracking-wider font-semibold flex-shrink-0"
                  style={{ color: "#64748b" }}>Ladder</span>
                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "#1e293b" }}>
                  <div className="h-full rounded-full transition-all"
                    style={{
                      width: `${data.ladder_summary.win_rate * 100}%`,
                      background: data.ladder_summary.win_rate >= 0.5
                        ? "linear-gradient(90deg, #16a34a, #4ade80)"
                        : "linear-gradient(90deg, #b91c1c, #f87171)",
                    }} />
                </div>
                <span className="text-[14px] font-black tabular-nums flex-shrink-0"
                  style={{ color: data.ladder_summary.win_rate >= 0.5 ? "#4ade80" : "#f87171" }}>
                  {(data.ladder_summary.win_rate * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center gap-3 text-[12px] flex-shrink-0">
                <span style={{ color: "#4ade80" }}><strong>{data.ladder_summary.wins}</strong> V</span>
                <span style={{ color: "#475569" }}>{data.ladder_summary.total}</span>
                <span style={{ color: "#f87171" }}><strong>{data.ladder_summary.losses}</strong> D</span>
              </div>
            </div>
          </div>

          {/* ── STATS GRID ─────────────────────────────────────────────────── */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Win Rate",     value: `${(data.win_rate * 100).toFixed(1)}%`,        color: "#4ade80" },
              { label: "Vitórias",     value: data.wins.toLocaleString(),                    color: "#818cf8" },
              { label: "Batalhas",     value: data.battle_count.toLocaleString(),             color: "#94a3b8" },
              { label: "3-Coroas",     value: `${(data.three_crown_rate * 100).toFixed(0)}%`, color: "#f59e0b" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-xl p-3 text-center"
                style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
                <p className="text-xl font-black tabular-nums" style={{ color }}>{value}</p>
                <p className="text-[10px] mt-0.5" style={{ color: "#64748b" }}>{label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Melhor challenge",   value: `${data.challenge_max_wins ?? 0} wins`, color: "#c084fc" },
              { label: "Cards de challenge", value: (data.challenge_cards_won ?? 0).toLocaleString(), color: "#4ade80" },
              { label: "Doações totais",     value: (data.total_donations ?? 0).toLocaleString(), color: "#f59e0b" },
              { label: "Cards no máx",       value: `${data.cards_maxed} / ${data.cards_owned}`, color: "#4ade80" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-xl p-3 text-center"
                style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
                <p className="text-xl font-black tabular-nums" style={{ color }}>{value}</p>
                <p className="text-[10px] mt-0.5" style={{ color: "#64748b" }}>{label}</p>
              </div>
            ))}
          </div>

          {/* ── DECK ATUAL ─────────────────────────────────────────────────── */}
          {data.current_deck && data.current_deck.length > 0 && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-black text-[15px]" style={{ color: "#f1f5f9" }}>Deck Atual</h2>
                <div className="flex items-center gap-1.5">
                  <Zap size={13} style={{ color: "#c084fc" }} />
                  <span className="font-black text-[14px]" style={{ color: "#c084fc" }}>
                    {deckElixir} elixir médio
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                {data.current_deck.map((card, i) => (
                  <div key={`deck-${card.id}-${i}`} className="flex flex-col items-center gap-1.5">
                    <CRCard card={card} size="lg" />
                    <p className="text-[9px] text-center leading-tight font-semibold w-full"
                      style={{ color: "#94a3b8" }}>
                      {card.name}
                    </p>
                    {card.elixir > 0 && (
                      <span className="text-[9px] font-bold" style={{ color: "#c084fc" }}>
                        {card.elixir} elixir
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {data.favourite_card && (
                <div className="flex items-center gap-2 mt-4 pt-3"
                  style={{ borderTop: "1px solid #1e293b" }}>
                  <span className="text-[11px] font-semibold" style={{ color: "#64748b" }}>Carta favorita:</span>
                  {data.favourite_card.icon_url && (
                    <img src={data.favourite_card.icon_url} alt={data.favourite_card.name}
                      className="w-7 h-7 object-contain rounded" />
                  )}
                  <span className="text-[12px] font-bold" style={{ color: rarityStyle(data.favourite_card.rarity).label }}>
                    {data.favourite_card.name}
                  </span>
                  <StarLevel stars={data.favourite_card.star_level} />
                </div>
              )}
            </div>
          )}

          {/* ── TEMPORADAS ─────────────────────────────────────────────────── */}
          {data.league_stats && (data.league_stats.current_season || data.league_stats.best_season) && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <h2 className="font-black text-[15px] mb-4" style={{ color: "#f1f5f9" }}>Temporadas</h2>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Atual",    s: data.league_stats.current_season,  color: "#4ade80" },
                  { label: "Anterior", s: data.league_stats.previous_season, color: "#94a3b8" },
                  { label: "Melhor",   s: data.league_stats.best_season,     color: "#f59e0b" },
                ].filter(x => x.s).map(({ label, s, color }) => (
                  <div key={label} className="rounded-xl p-3 text-center"
                    style={{ background: "#0a0f1e", border: `1px solid ${color}33` }}>
                    <p className="text-[10px] mb-1 font-semibold" style={{ color: "#64748b" }}>{label}</p>
                    <div className="flex items-center justify-center gap-1.5">
                      <Trophy size={14} style={{ color }} />
                      <p className="text-2xl font-black tabular-nums" style={{ color }}>
                        {s!.trophies?.toLocaleString() ?? s!.best_trophies?.toLocaleString() ?? "—"}
                      </p>
                    </div>
                    {s!.rank && (
                      <p className="text-[10px] mt-0.5" style={{ color: "#64748b" }}>
                        Rank #{s!.rank.toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── BADGES ─────────────────────────────────────────────────────── */}
          {data.badges && data.badges.length > 0 && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <h2 className="font-black text-[15px] mb-4" style={{ color: "#f1f5f9" }}>
                Conquistas <span className="text-[13px] font-normal" style={{ color: "#64748b" }}>({data.badges.length})</span>
              </h2>
              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-3">
                {data.badges.map((badge, i) => {
                  const pct = badge.progress != null && badge.target
                    ? Math.round((badge.progress / badge.target) * 100) : null;
                  const isMax = badge.level != null && badge.max_level != null
                    && badge.level >= badge.max_level;
                  return (
                    <div key={i} className="group relative flex flex-col items-center gap-1">
                      <div className="relative">
                        {badge.icon_url
                          ? <img src={badge.icon_url} alt={badge.name}
                              className="w-10 h-10 object-contain"
                              style={{ filter: isMax ? "drop-shadow(0 0 6px #f59e0b)" : undefined }} />
                          : <div className="w-10 h-10 rounded-lg" style={{ background: "#1e293b" }} />
                        }
                      </div>
                      {badge.level != null && (
                        <span className="text-[8px] font-black tabular-nums"
                          style={{ color: isMax ? "#f59e0b" : "#64748b" }}>
                          {badge.level}{badge.max_level ? `/${badge.max_level}` : ""}
                        </span>
                      )}
                      {pct != null && (
                        <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: "#1e293b" }}>
                          <div className="h-full rounded-full"
                            style={{ width: `${Math.min(pct, 100)}%`,
                                     background: isMax ? "#f59e0b" : "#6366f1" }} />
                        </div>
                      )}

                      {/* Tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 pointer-events-none
                        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        <div className="rounded-xl px-3 py-2 text-[10px] shadow-xl"
                          style={{ background: "#0a0f1e", border: "1px solid #334155", color: "#f1f5f9" }}>
                          <div className="font-bold">{badge.name.replace(/([A-Z])/g, " $1").trim()}</div>
                          {pct != null && (
                            <div style={{ color: "#94a3b8" }}>{badge.progress}/{badge.target} ({pct}%)</div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── COLEÇÃO DE CARTAS ──────────────────────────────────────────── */}
          {data.card_collection && data.card_collection.length > 0 && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-black text-[15px]" style={{ color: "#f1f5f9" }}>
                  Coleção de Cartas
                </h2>
                <div className="flex items-center gap-3 text-[11px]">
                  <span style={{ color: "#f59e0b" }}>{data.cards_maxed} maxadas</span>
                  <span style={{ color: "#64748b" }}>{data.cards_owned} total</span>
                </div>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-3">
                {visibleCards.map((card, i) => (
                  <div key={`col-${card.id}-${i}`} className="flex flex-col items-center gap-1">
                    <CRCard card={card} size="sm" />
                    <StarLevel stars={card.star_level} />
                  </div>
                ))}
              </div>

              {data.card_collection.length > 60 && (
                <button
                  onClick={() => setShowAllCards(v => !v)}
                  className="w-full mt-4 py-2 rounded-xl text-[12px] font-semibold transition-colors"
                  style={{ background: "#1e293b", color: "#94a3b8", border: "1px solid #334155" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#334155")}
                  onMouseLeave={e => (e.currentTarget.style.background = "#1e293b")}
                >
                  {showAllCards
                    ? "Mostrar menos"
                    : `Ver todas (${data.card_collection.length})`}
                </button>
              )}
            </div>
          )}

          {/* ── EVOLUÇÃO DE TROFÉUS ────────────────────────────────────────── */}
          {progressionData.length >= 2 && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp size={15} style={{ color: "#f59e0b" }} />
                <h2 className="font-black text-[15px]" style={{ color: "#f1f5f9" }}>Evolução de Troféus</h2>
                <span className="text-[11px] ml-auto" style={{ color: "#64748b" }}>
                  {progressionData.length} snapshots
                </span>
              </div>
              <p className="text-[11px] mb-4" style={{ color: "#475569" }}>
                Histórico coletado pelo crawler — pontos no tempo em que o jogador foi visitado.
              </p>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={progressionData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trophyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}    />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#1e293b" tick={{ fill: "#475569", fontSize: 10 }} />
                  <YAxis stroke="#1e293b" tick={{ fill: "#475569", fontSize: 11 }}
                    tickFormatter={v => (v as number).toLocaleString()} domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{ background: "#0a0f1e", border: "1px solid #334155", borderRadius: 10 }}
                    formatter={(v: unknown) => [(v as number).toLocaleString(), "Troféus"]}
                    labelStyle={{ color: "#94a3b8" }} itemStyle={{ color: "#f59e0b" }}
                  />
                  <Area type="monotone" dataKey="trophies" name="Troféus"
                    stroke="#f59e0b" strokeWidth={2.5} fill="url(#trophyGrad)"
                    dot={{ fill: "#f59e0b", r: 3 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* ── CARTAS MAIS USADAS ─────────────────────────────────────────── */}
          {data.top_cards_used.length > 0 && (
            <div className="rounded-2xl p-4" style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
              <h2 className="font-black text-[15px] mb-4" style={{ color: "#f1f5f9" }}>Cartas mais usadas</h2>
              <div className="flex flex-wrap gap-3">
                {data.top_cards_used.map((card) => (
                  <div key={card.id}
                    className="flex flex-col items-center gap-1 w-16 p-2 rounded-xl cursor-default transition-all"
                    style={{ background: "#0a0f1e", border: "1px solid #1e293b" }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = "#4f46e5")}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = "#1e293b")}>
                    {card.icon_url
                      ? <img src={card.icon_url} alt={card.name}
                          className="w-10 h-10 object-contain rounded-lg"
                          style={{ border: "1.5px solid #1e293b" }} />
                      : <div className="w-10 h-10 rounded-lg" style={{ background: "#1e293b" }} />
                    }
                    <p className="text-[8px] text-center leading-tight font-semibold line-clamp-2"
                      style={{ color: "#94a3b8" }}>{card.name}</p>
                    <span className="text-[9px] font-bold" style={{ color: "#64748b" }}>
                      {card.uses}× usado
                    </span>
                    {card.global_wr != null && <WinRateCell wr={card.global_wr} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── BATALHAS RECENTES ──────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{ background: "#0f172a", border: "1px solid #1e293b" }}>
            <div className="flex items-center justify-between px-4 py-3.5"
              style={{ borderBottom: "1px solid #1e293b" }}>
              <h2 className="font-black text-[15px]" style={{ color: "#f1f5f9" }}>Batalhas Recentes</h2>
              <span className="text-[11px]" style={{ color: "#475569" }}>
                {data.ladder_summary.total} no dataset
              </span>
            </div>
            <div>
              {data.recent_battles.slice(0, 10).map((b, i) => (
                <BattleRow key={i} battle={b as BattleData} />
              ))}
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
