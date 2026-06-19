import { useState, useMemo, useEffect } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords, Trophy, TrendingUp, Shield, Zap, Crown } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { playerApi, PlayerCard } from "../lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { ElixirGem } from "../components/ui/ElixirGem";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";

// ─── Clash Royale color system ────────────────────────────────────────────────
//   Derived from actual CR game UI and royaleapi.com visual reference

const CR = {
  bg:       "#0b1527",   // main navy
  panel:    "#0e1e38",   // card panels
  inner:    "#09142a",   // nested sections
  border:   "#1c3a6e",   // panel borders
  gold:     "#f7b731",   // trophies / king level
  goldDark: "#c48a10",
  win:      "#43d079",
  loss:     "#f04040",
  text:     "#ffffff",
  text2:    "#c8d6e8",
  text3:    "#5a7fa8",
  elixir:   "#c084fc",
};

const RARITY_MAP: Record<string, { border: string; bg: string; label: string; glow: string }> = {
  common:              { border: "#9aa7b8", bg: "#1e2d40", label: "#c8d6e0", glow: "rgba(154,167,184,0.35)" },
  rare:                { border: "#0095ff", bg: "#00285a", label: "#60c0ff", glow: "rgba(0,149,255,0.45)"   },
  epic:                { border: "#aa00ff", bg: "#280050", label: "#cc60ff", glow: "rgba(170,0,255,0.45)"   },
  legendary:           { border: "#ff8800", bg: "#3d1800", label: "#ffbb55", glow: "rgba(255,136,0,0.50)"   },
  champion:            { border: "#ff0066", bg: "#3d0020", label: "#ff80b0", glow: "rgba(255,0,102,0.50)"   },
  "gold royale":       { border: "#ffd700", bg: "#3d2d00", label: "#ffe566", glow: "rgba(255,215,0,0.50)"   },
  "ultimate champion": { border: "#00c4cc", bg: "#003d42", label: "#80e8f0", glow: "rgba(0,196,204,0.50)"   },
};

function rs(rarity: string) {
  return RARITY_MAP[rarity.toLowerCase()] ?? RARITY_MAP.common;
}

// Supercell stores Common cards with +2 level offset (stored max 16 = display max 14)
function dispLv(level: number, maxLevel: number) { return maxLevel >= 15 ? level - 2 : level; }
function dispMax(maxLevel: number)               { return maxLevel >= 15 ? 14 : maxLevel; }

// ─── CRCard ───────────────────────────────────────────────────────────────────

function CRCard({ card, size = "md" }: { card: PlayerCard; size?: "sm" | "md" | "lg" }) {
  const style = rs(card.rarity);
  const lv    = dispLv(card.level, card.max_level);
  const mlv   = dispMax(card.max_level);
  const maxed = lv >= mlv;
  const dim   = size === "lg" ? 68 : size === "md" ? 56 : 44;
  const border = maxed ? CR.gold : style.border;
  const shadow = maxed
    ? `0 0 12px ${CR.gold}99, 0 0 24px ${CR.gold}44`
    : `0 0 8px ${style.glow}`;

  return (
    <div className="group relative flex flex-col items-center">
      {/* Card frame: rarity bg + image fills entirely */}
      <div
        className="relative rounded-lg overflow-hidden flex-shrink-0"
        style={{ width: dim, height: dim, background: style.bg, border: `2px solid ${border}`, boxShadow: shadow }}
      >
        {card.icon_url
          ? <img
              src={card.icon_url}
              alt={card.name}
              className="w-full h-full"
              style={{ objectFit: "cover", opacity: card.count === 0 && card.level === 0 ? 0.4 : 1 }}
            />
          : <div className="w-full h-full" />
        }

        {/* Star level — top-right inside frame */}
        {card.star_level > 0 && (
          <span
            className="absolute top-0.5 right-0.5 leading-none font-black"
            style={{
              fontSize: 8,
              letterSpacing: -1,
              color: card.star_level === 3 ? CR.gold : card.star_level === 2 ? "#b8c8d8" : "#c07030",
              textShadow: "0 0 4px rgba(0,0,0,0.9)",
            }}
          >
            {"★".repeat(card.star_level)}
          </span>
        )}

        {/* Level strip — bottom of card */}
        <div
          className="absolute bottom-0 left-0 right-0 text-center font-black leading-none"
          style={{
            fontSize: size === "sm" ? 9 : 10,
            paddingTop: 2,
            paddingBottom: 2,
            background: maxed
              ? `linear-gradient(180deg, ${CR.gold}dd, ${CR.goldDark}dd)`
              : "rgba(0,0,0,0.78)",
            color: maxed ? "#0b1527" : "#e8ecf0",
          }}
        >
          {lv}
        </div>
      </div>

      {/* Hover tooltip */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 pointer-events-none
        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
        <div className="rounded-xl px-3 py-2 text-[11px] shadow-2xl space-y-0.5"
          style={{ background: CR.inner, border: `1px solid ${style.border}`, color: CR.text }}>
          <div className="font-bold text-[12px]">{card.name}</div>
          <div style={{ color: style.label }}>
            {card.rarity.charAt(0).toUpperCase() + card.rarity.slice(1)}
            {card.elixir > 0 && <span style={{ color: CR.elixir }}> · {card.elixir}</span>}
          </div>
          <div style={{ color: CR.text3 }}>
            Nv {lv}/{mlv}
            {card.star_level > 0 && <span style={{ color: CR.gold }}> · {"★".repeat(card.star_level)}</span>}
          </div>
          {card.count > 0 && <div style={{ color: CR.text3 }}>{card.count.toLocaleString("pt-BR")} cópias</div>}
        </div>
      </div>
    </div>
  );
}

// ─── SmallCard (used in battle rows) ─────────────────────────────────────────

function SmallCard({ card }: { card: { id: string; icon_url: string; name: string; elixir: number } }) {
  return (
    <div className="group relative">
      <div className="w-9 h-9 rounded overflow-hidden flex-shrink-0"
        style={{ background: "#1e2d40", border: "1.5px solid #2a4060" }}>
        {card.icon_url
          ? <img src={card.icon_url} alt={card.name} className="w-full h-full" style={{ objectFit: "cover" }} />
          : <div className="w-full h-full" />
        }
      </div>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 pointer-events-none
        opacity-0 group-hover:opacity-100 whitespace-nowrap">
        <div className="rounded px-2 py-1 text-[9px]"
          style={{ background: CR.inner, border: `1px solid ${CR.border}`, color: CR.text }}>
          {card.name}
          {card.elixir > 0 && <span style={{ color: CR.elixir }}> {card.elixir}</span>}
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

function BattleRow({ battle }: { battle: BattleData }) {
  const won = battle.result === "win";
  const tc  = battle.trophy_change;
  return (
    <div className="px-3 py-3 transition-colors"
      style={{ borderBottom: `1px solid ${CR.border}` }}
      onMouseEnter={e => (e.currentTarget.style.background = "#0d1e38")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>

      {/* Mobile: stacked layout; sm+: side by side */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">

        {/* Result + score */}
        <div className="flex items-center gap-2 sm:flex-col sm:items-center sm:gap-1 sm:w-24 flex-shrink-0">
          <span className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
            style={won
              ? { background: "#0a2a10", color: CR.win,  border: `1px solid ${CR.win}55`  }
              : { background: "#2a0a0a", color: CR.loss, border: `1px solid ${CR.loss}55` }}>
            {won ? "Vitória" : "Derrota"}
          </span>
          <span className="font-mono font-black text-[13px]"
            style={{ color: won ? CR.win : CR.loss }}>
            {battle.crowns}–{battle.opponent_crowns}
          </span>
          <span className="font-mono text-[11px] font-semibold flex items-center gap-0.5"
            style={{ color: tc >= 0 ? CR.win : CR.loss }}>
            {tc >= 0 ? "+" : ""}{tc}<Trophy size={9} style={{ color: CR.gold }} />
          </span>
        </div>

        {/* My deck */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 mb-1">
            <ElixirGem cost={battle.my_elixir_avg.toFixed(1)} className="text-[9px]" />
          </div>
          <div className="flex flex-wrap gap-1">
            {battle.my_deck.map((c, i) => <SmallCard key={`${c.id}-${i}`} card={c} />)}
          </div>
        </div>

        <Swords size={11} className="hidden sm:block flex-shrink-0" style={{ color: CR.text3 }} />

        {/* Opponent deck */}
        <div className="flex-1 min-w-0">
          <p className="text-[9px] uppercase tracking-wider mb-1" style={{ color: CR.text3 }}>Adversário</p>
          <div className="flex flex-wrap gap-1 sm:justify-end">
            {battle.opp_deck?.map((c, i) => <SmallCard key={`${c.id}-${i}`} card={c} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function StatBox({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="rounded-xl p-3 text-center"
      style={{ background: CR.inner, border: `1px solid ${CR.border}` }}>
      <p className="text-lg sm:text-xl font-black tabular-nums leading-tight" style={{ color }}>{value}</p>
      <p className="text-[10px] mt-0.5 leading-tight" style={{ color: CR.text3 }}>{label}</p>
    </div>
  );
}

function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl p-4" style={{ background: CR.panel, border: `1px solid ${CR.border}` }}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-black text-[15px]" style={{ color: CR.text }}>{title}</h2>
        {aside}
      </div>
      {children}
    </div>
  );
}

// ─── PlayerSearch ─────────────────────────────────────────────────────────────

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
    queryKey:  ["player-progression", search],
    queryFn:   () => playerApi.progression(search),
    enabled:   search.length > 3,
    staleTime: 5 * 60 * 1000,
  });

  const progressionData = useMemo(() => {
    if (!progression?.available || progression.snapshots.length < 2) return [];
    return progression.snapshots.map(s => ({
      date:    new Date(s.collected_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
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
      <PageHeader title="Player Lookup" description="Perfil completo ao vivo via API Supercell." />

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
          style={{ background: "#1a0808", border: `1px solid ${CR.loss}66`, color: CR.loss }}>
          Jogador não encontrado. Verifique a tag e tente novamente.
        </div>
      )}

      {data && (
        <div className="space-y-4">

          {/* ── HEADER ───────────────────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{
              background: "linear-gradient(160deg, #0d1f3c 0%, #102648 60%, #0d1f3c 100%)",
              border: `1px solid ${CR.border}`,
            }}>

            {/* Top section */}
            <div className="px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
              <div className="flex items-start gap-3 sm:gap-4">

                {/* Profile icon / King tower */}
                <div className="relative flex-shrink-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden flex items-center justify-center"
                    style={{
                      background: "linear-gradient(135deg, #1a3a80, #0d2060)",
                      border: `2.5px solid ${CR.gold}`,
                      boxShadow: `0 0 18px ${CR.gold}55`,
                    }}>
                    {data.profile_icon_url
                      ? <img src={data.profile_icon_url} alt="" className="w-full h-full" style={{ objectFit: "cover" }} />
                      : <Crown size={26} style={{ color: CR.gold }} />
                    }
                  </div>
                  {/* King level badge */}
                  <div className="absolute -bottom-1.5 -right-1.5 rounded-lg px-2 py-0.5 text-[11px] font-black leading-none"
                    style={{ background: CR.gold, color: "#0b1527", border: `1.5px solid ${CR.goldDark}` }}>
                    {data.level}
                  </div>
                </div>

                {/* Name + meta */}
                <div className="flex-1 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black truncate leading-tight" style={{ color: CR.text }}>
                    {data.name}
                  </h1>
                  <p className="font-mono text-[11px] mb-2" style={{ color: CR.text3 }}>{data.tag}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.arena?.name && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ background: `${CR.gold}22`, color: CR.gold, border: `1px solid ${CR.gold}44` }}>
                        {data.arena.name}
                      </span>
                    )}
                    {data.clan && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{ background: "#ffffff14", color: CR.text2, border: "1px solid #ffffff22" }}>
                        <Shield size={9} />
                        <span className="truncate max-w-[80px] sm:max-w-none">{data.clan.name}</span>
                        {data.clan.role && (
                          <span style={{ color: CR.text3 }}>
                            {" · "}{data.clan.role === "coLeader" ? "Co-líder"
                              : data.clan.role === "leader"    ? "Líder"
                              : data.clan.role === "elder"     ? "Ancião" : "Membro"}
                          </span>
                        )}
                      </span>
                    )}
                    {archetypeData && archetypeData.archetype !== "Indefinido" && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{
                          background: archetypeData.color + "28",
                          color: archetypeData.color,
                          border: `1px solid ${archetypeData.color}55`,
                        }}>
                        {archetypeData.archetype} · {archetypeData.avg_elixir?.toFixed(1)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Trophies */}
                <div className="text-right flex-shrink-0">
                  <div className="flex items-center gap-1.5 justify-end">
                    <Trophy size={18} style={{ color: CR.gold }} />
                    <span className="text-2xl sm:text-4xl font-black tabular-nums" style={{ color: CR.gold }}>
                      {data.trophies.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: CR.text3 }}>
                    Máx: {data.best_trophies.toLocaleString()}
                  </p>
                  {data.legendary_trophies > 0 && (
                    <p className="text-[11px]" style={{ color: RARITY_MAP.legendary.label }}>
                      {data.legendary_trophies.toLocaleString()} lendários
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Win rate bar */}
            <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center gap-2 sm:gap-3"
              style={{ borderTop: `1px solid ${CR.border}` }}>
              <span className="text-[10px] uppercase tracking-wider font-semibold flex-shrink-0"
                style={{ color: CR.text3 }}>Ladder</span>
              <div className="flex-1 h-2 rounded-full overflow-hidden min-w-[60px]"
                style={{ background: "#1a2a48" }}>
                <div className="h-full rounded-full transition-all"
                  style={{
                    width: `${data.ladder_summary.win_rate * 100}%`,
                    background: data.ladder_summary.win_rate >= 0.5
                      ? `linear-gradient(90deg, #0d6030, ${CR.win})`
                      : `linear-gradient(90deg, #700000, ${CR.loss})`,
                  }} />
              </div>
              <span className="text-[14px] font-black tabular-nums flex-shrink-0"
                style={{ color: data.ladder_summary.win_rate >= 0.5 ? CR.win : CR.loss }}>
                {(data.ladder_summary.win_rate * 100).toFixed(1)}%
              </span>
              <div className="flex items-center gap-2 text-[12px] flex-shrink-0">
                <span style={{ color: CR.win }}><strong>{data.ladder_summary.wins}</strong> V</span>
                <span style={{ color: CR.text3 }}>{data.ladder_summary.total}</span>
                <span style={{ color: CR.loss }}><strong>{data.ladder_summary.losses}</strong> D</span>
              </div>
            </div>
          </div>

          {/* ── STATS ────────────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatBox label="Win Rate"  value={`${(data.win_rate * 100).toFixed(1)}%`}         color={CR.win}   />
            <StatBox label="Vitórias"  value={data.wins.toLocaleString()}                      color="#818cf8"  />
            <StatBox label="Batalhas"  value={data.battle_count.toLocaleString()}               color={CR.text2} />
            <StatBox label="3-Coroas"  value={`${(data.three_crown_rate * 100).toFixed(0)}%`}  color={CR.gold}  />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatBox label="Melhor challenge"   value={`${data.challenge_max_wins ?? 0} wins`}                  color="#c084fc" />
            <StatBox label="Cards de challenge" value={(data.challenge_cards_won ?? 0).toLocaleString()}         color={CR.win}  />
            <StatBox label="Doações totais"     value={(data.total_donations ?? 0).toLocaleString()}             color={CR.gold} />
            <StatBox label="Cards no máx"       value={`${data.cards_maxed} / ${data.cards_owned}`}             color={CR.win}  />
          </div>

          {/* ── DECK ATUAL ───────────────────────────────────────────────────── */}
          {data.current_deck?.length > 0 && (
            <Panel title="Deck Atual" aside={
              deckElixir && (
                <div className="flex items-center gap-1.5">
                  <Zap size={13} style={{ color: CR.elixir }} />
                  <span className="font-black text-[14px]" style={{ color: CR.elixir }}>{deckElixir}</span>
                </div>
              )
            }>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 sm:gap-3">
                {data.current_deck.map((card, i) => (
                  <div key={`deck-${card.id}-${i}`} className="flex flex-col items-center gap-1">
                    <CRCard card={card} size="lg" />
                    <p className="text-[8px] text-center leading-tight font-semibold w-full"
                      style={{ color: CR.text3 }}>
                      {card.name}
                    </p>
                  </div>
                ))}
              </div>
              {data.favourite_card && (
                <div className="flex items-center gap-2 mt-4 pt-3"
                  style={{ borderTop: `1px solid ${CR.border}` }}>
                  <span className="text-[11px]" style={{ color: CR.text3 }}>Carta favorita:</span>
                  {data.favourite_card.icon_url && (
                    <div className="w-7 h-7 rounded overflow-hidden flex-shrink-0"
                      style={{ border: `1.5px solid ${rs(data.favourite_card.rarity).border}` }}>
                      <img src={data.favourite_card.icon_url} alt={data.favourite_card.name}
                        className="w-full h-full" style={{ objectFit: "cover" }} />
                    </div>
                  )}
                  <span className="text-[12px] font-bold"
                    style={{ color: rs(data.favourite_card.rarity).label }}>
                    {data.favourite_card.name}
                  </span>
                </div>
              )}
            </Panel>
          )}

          {/* ── TEMPORADAS ───────────────────────────────────────────────────── */}
          {data.league_stats && (data.league_stats.current_season || data.league_stats.best_season) && (
            <Panel title="Temporadas">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: "Atual",    s: data.league_stats.current_season,  color: CR.win   },
                  { label: "Anterior", s: data.league_stats.previous_season, color: CR.text2 },
                  { label: "Melhor",   s: data.league_stats.best_season,     color: CR.gold  },
                ].filter(x => x.s).map(({ label, s, color }) => (
                  <div key={label} className="rounded-xl p-3 text-center"
                    style={{ background: CR.inner, border: `1px solid ${color}33` }}>
                    <p className="text-[10px] mb-1 font-semibold" style={{ color: CR.text3 }}>{label}</p>
                    <div className="flex items-center justify-center gap-1.5">
                      <Trophy size={14} style={{ color }} />
                      <p className="text-2xl font-black tabular-nums" style={{ color }}>
                        {s!.trophies?.toLocaleString() ?? s!.best_trophies?.toLocaleString() ?? "—"}
                      </p>
                    </div>
                    {s!.rank && (
                      <p className="text-[10px] mt-0.5" style={{ color: CR.text3 }}>
                        Rank #{s!.rank.toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* ── CONQUISTAS / BADGES ──────────────────────────────────────────── */}
          {data.badges?.length > 0 && (
            <Panel
              title="Conquistas"
              aside={<span className="text-[12px]" style={{ color: CR.text3 }}>({data.badges.length})</span>}
            >
              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2 sm:gap-3">
                {data.badges.map((badge, i) => {
                  const pct = badge.progress != null && badge.target
                    ? Math.round((badge.progress / badge.target) * 100) : null;
                  const isMax = badge.level != null && badge.max_level != null
                    && badge.level >= badge.max_level;
                  return (
                    <div key={i} className="group relative flex flex-col items-center gap-1">
                      {/* Badge frame — fills entirely */}
                      <div
                        className="rounded-lg overflow-hidden flex-shrink-0"
                        style={{
                          width: 44, height: 44,
                          background: CR.inner,
                          border: `1.5px solid ${isMax ? CR.gold : CR.border}`,
                          boxShadow: isMax ? `0 0 10px ${CR.gold}77` : undefined,
                        }}
                      >
                        {badge.icon_url
                          ? <img
                              src={badge.icon_url}
                              alt={badge.name}
                              className="w-full h-full"
                              style={{ objectFit: "cover" }}
                            />
                          : <div className="w-full h-full" />
                        }
                      </div>
                      {badge.level != null && (
                        <span className="text-[8px] font-black tabular-nums leading-none"
                          style={{ color: isMax ? CR.gold : CR.text3 }}>
                          {badge.level}{badge.max_level ? `/${badge.max_level}` : ""}
                        </span>
                      )}
                      {pct != null && (
                        <div className="w-full h-1 rounded-full overflow-hidden"
                          style={{ background: "#1a2a48" }}>
                          <div className="h-full rounded-full"
                            style={{ width: `${Math.min(pct, 100)}%`,
                                     background: isMax ? CR.gold : "#4060c0" }} />
                        </div>
                      )}

                      {/* Tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 pointer-events-none
                        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        <div className="rounded-xl px-3 py-2 text-[10px] shadow-xl"
                          style={{ background: CR.inner, border: `1px solid ${CR.border}`, color: CR.text }}>
                          <div className="font-bold">{badge.name.replace(/([A-Z])/g, " $1").trim()}</div>
                          {pct != null && (
                            <div style={{ color: CR.text3 }}>
                              {badge.progress}/{badge.target} ({pct}%)
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}

          {/* ── COLEÇÃO DE CARTAS ────────────────────────────────────────────── */}
          {data.card_collection?.length > 0 && (
            <Panel
              title="Coleção de Cartas"
              aside={
                <div className="flex items-center gap-3 text-[11px]">
                  <span style={{ color: CR.gold }}>{data.cards_maxed} maxadas</span>
                  <span style={{ color: CR.text3 }}>{data.cards_owned} total</span>
                </div>
              }
            >
              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5 sm:gap-2">
                {visibleCards.map((card, i) => (
                  <CRCard key={`col-${card.id}-${i}`} card={card} size="sm" />
                ))}
              </div>
              {data.card_collection.length > 60 && (
                <button
                  onClick={() => setShowAllCards(v => !v)}
                  className="w-full mt-4 py-2 rounded-xl text-[12px] font-semibold"
                  style={{ background: CR.inner, color: CR.text2, border: `1px solid ${CR.border}` }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#1a2a48")}
                  onMouseLeave={e => (e.currentTarget.style.background = CR.inner)}>
                  {showAllCards ? "Mostrar menos" : `Ver todas (${data.card_collection.length})`}
                </button>
              )}
            </Panel>
          )}

          {/* ── CARTAS MAIS USADAS ───────────────────────────────────────────── */}
          {data.top_cards_used.length > 0 && (
            <Panel title="Cartas Mais Usadas">
              <div className="flex flex-wrap gap-2">
                {data.top_cards_used.map((card) => (
                  <div key={card.id}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl w-16"
                    style={{ background: CR.inner, border: `1px solid ${CR.border}`, cursor: "default" }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = "#4060c0")}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = CR.border)}>
                    <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0"
                      style={{ background: "#1e2d40", border: `1.5px solid ${CR.border}` }}>
                      {card.icon_url
                        ? <img src={card.icon_url} alt={card.name}
                            className="w-full h-full" style={{ objectFit: "cover" }} />
                        : <div className="w-full h-full" />
                      }
                    </div>
                    <p className="text-[8px] text-center leading-tight font-semibold line-clamp-2"
                      style={{ color: CR.text3 }}>{card.name}</p>
                    <span className="text-[9px] font-bold" style={{ color: CR.text3 }}>{card.uses}×</span>
                    {card.global_wr != null && <WinRateCell wr={card.global_wr} />}
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* ── EVOLUÇÃO DE TROFÉUS ──────────────────────────────────────────── */}
          {progressionData.length >= 2 && (
            <Panel
              title="Evolução de Troféus"
              aside={<span className="text-[11px]" style={{ color: CR.text3 }}>{progressionData.length} snapshots</span>}
            >
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={progressionData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trophyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={CR.gold} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={CR.gold} stopOpacity={0}   />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={CR.border} />
                  <XAxis dataKey="date" stroke={CR.border} tick={{ fill: CR.text3, fontSize: 10 }} />
                  <YAxis stroke={CR.border} tick={{ fill: CR.text3, fontSize: 11 }}
                    tickFormatter={v => (v as number).toLocaleString()} domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{ background: CR.inner, border: `1px solid ${CR.border}`, borderRadius: 10 }}
                    formatter={(v: unknown) => [(v as number).toLocaleString(), "Troféus"]}
                    labelStyle={{ color: CR.text3 }} itemStyle={{ color: CR.gold }}
                  />
                  <Area type="monotone" dataKey="trophies" name="Troféus"
                    stroke={CR.gold} strokeWidth={2.5} fill="url(#trophyGrad)"
                    dot={{ fill: CR.gold, r: 3 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </Panel>
          )}

          {/* ── BATALHAS RECENTES ────────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{ background: CR.panel, border: `1px solid ${CR.border}` }}>
            <div className="flex items-center justify-between px-4 py-3.5"
              style={{ borderBottom: `1px solid ${CR.border}` }}>
              <h2 className="font-black text-[15px]" style={{ color: CR.text }}>Batalhas Recentes</h2>
              <span className="text-[11px]" style={{ color: CR.text3 }}>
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
