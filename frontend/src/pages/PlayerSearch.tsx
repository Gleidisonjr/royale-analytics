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

// ─── Clash Royale palette (in-game vivid colors) ──────────────────────────────
const CR = {
  bg:     "#0d47a1",   // azul real CR — fundo dos painéis
  bgDark: "#0a2d6e",   // azul mais escuro — seções internas
  bgDeep: "#071e50",   // mais escuro — stat boxes, etc.
  border: "#ffd700",   // ouro brilhante — bordas principais
  borderSub: "#e0a800",// ouro escuro — bordas secundárias
  gold:   "#ff8f00",   // laranja-ouro — troféus
  goldTxt:"#ffd740",   // ouro brilhante — texto dourado
  text:   "#ffffff",
  text2:  "#bbdefb",   // azul claro
  text3:  "#64b5f6",   // azul médio
  win:    "#4caf50",
  loss:   "#f44336",
  elixir: "#ce93d8",
  header: "linear-gradient(160deg, #1565c0 0%, #0d47a1 50%, #0a2d6e 100%)",
};

// Raridade → cor de borda + fundo do frame da carta
const RARITY: Record<string, { border: string; bg: string; label: string }> = {
  common:              { border: "#9e9e9e", bg: "#1a2a40",   label: "#e0e0e0" },
  rare:                { border: "#f57c00", bg: "#3d1800",   label: "#ffb74d" },
  epic:                { border: "#9c27b0", bg: "#1a0038",   label: "#e040fb" },
  legendary:           { border: "#ffd700", bg: "#3d2a00",   label: "#ffd740" },
  champion:            { border: "#e91e63", bg: "#3d0020",   label: "#f48fb1" },
  "gold royale":       { border: "#ffc107", bg: "#3d2a00",   label: "#fff176" },
  "ultimate champion": { border: "#00bcd4", bg: "#00232e",   label: "#80deea" },
};

function rStyle(rarity: string) {
  return RARITY[rarity.toLowerCase()] ?? RARITY.common;
}

// Supercell stores Common cards with +2 level offset (stored max 16 = display max 14)
function dispLv(level: number, maxLevel: number)  { return maxLevel >= 15 ? level - 2 : level; }
function dispMax(maxLevel: number)                 { return maxLevel >= 15 ? 14 : maxLevel; }

// ─── CRCard ───────────────────────────────────────────────────────────────────
// Usa background-image CSS para garantir preenchimento total do quadrado

function CRCard({ card, size = "md" }: { card: PlayerCard; size?: "sm" | "md" | "lg" }) {
  const rs    = rStyle(card.rarity);
  const lv    = dispLv(card.level, card.max_level);
  const mlv   = dispMax(card.max_level);
  const maxed = lv >= mlv;
  const dim   = size === "lg" ? 72 : size === "md" ? 56 : 44;
  const lvSz  = size === "sm" ? 9 : 10;
  const border = maxed ? CR.border : rs.border;
  const glow   = maxed
    ? `0 0 14px ${CR.border}cc, 0 0 28px ${CR.border}66`
    : `0 0 8px ${rs.border}88`;

  return (
    <div className="group relative flex flex-col items-center">
      <div
        className="relative flex-shrink-0"
        style={{
          width: dim, height: dim,
          borderRadius: 8,
          border: `2.5px solid ${border}`,
          boxShadow: glow,
          background: rs.bg,
          backgroundImage: card.icon_url ? `url(${card.icon_url})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          opacity: card.count === 0 && card.level === 0 ? 0.45 : 1,
          overflow: "hidden",
        }}
      >
        {/* Star level — canto superior direito */}
        {card.star_level > 0 && (
          <span
            className="absolute top-0.5 right-0.5 font-black leading-none"
            style={{
              fontSize: 8,
              letterSpacing: -1,
              color: card.star_level === 3 ? CR.border : card.star_level === 2 ? "#e0e0e0" : "#bf8040",
              textShadow: "0 0 5px rgba(0,0,0,0.9)",
            }}
          >
            {"★".repeat(card.star_level)}
          </span>
        )}

        {/* Nível — faixa no fundo da carta */}
        <div
          className="absolute bottom-0 left-0 right-0 text-center font-black leading-none"
          style={{
            fontSize: lvSz,
            paddingTop: 2,
            paddingBottom: 2,
            background: maxed
              ? `linear-gradient(180deg, ${CR.border}ee, ${CR.borderSub}ee)`
              : "rgba(0,0,0,0.78)",
            color: maxed ? "#0a2d6e" : "#ffffff",
          }}
        >
          {lv}
        </div>
      </div>

      {/* Tooltip hover */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 pointer-events-none
        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
        <div
          className="rounded-xl px-3 py-2 text-[11px] shadow-2xl space-y-0.5"
          style={{ background: CR.bgDeep, border: `1.5px solid ${rs.border}`, color: CR.text }}
        >
          <div className="font-bold text-[12px]">{card.name}</div>
          <div style={{ color: rs.label }}>
            {card.rarity.charAt(0).toUpperCase() + card.rarity.slice(1)}
            {card.elixir > 0 && <span style={{ color: CR.elixir }}> · {card.elixir}</span>}
          </div>
          <div style={{ color: CR.text3 }}>
            Nv {lv}/{mlv}
            {card.star_level > 0 && <span style={{ color: CR.goldTxt }}> · {"★".repeat(card.star_level)}</span>}
          </div>
          {card.count > 0 && (
            <div style={{ color: CR.text3 }}>{card.count.toLocaleString("pt-BR")} cópias</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── SmallCard (batalhas) ─────────────────────────────────────────────────────

function SmallCard({ card }: { card: { id: string; icon_url: string; name: string; elixir: number } }) {
  return (
    <div className="group relative">
      <div
        className="w-9 h-9 rounded flex-shrink-0"
        style={{
          background: "#1a2a40",
          border: `1.5px solid ${CR.borderSub}`,
          backgroundImage: card.icon_url ? `url(${card.icon_url})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 pointer-events-none
        opacity-0 group-hover:opacity-100 whitespace-nowrap">
        <div className="rounded px-2 py-1 text-[9px]"
          style={{ background: CR.bgDeep, border: `1px solid ${CR.border}44`, color: CR.text }}>
          {card.name}
          {card.elixir > 0 && <span style={{ color: CR.elixir }}> {card.elixir}</span>}
        </div>
      </div>
    </div>
  );
}

// ─── BattleRow ────────────────────────────────────────────────────────────────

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
    <div
      className="px-3 py-3 transition-colors"
      style={{ borderBottom: `1px solid ${CR.bgDark}` }}
      onMouseEnter={e => (e.currentTarget.style.background = "#1565c033")}
      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">

        {/* Resultado */}
        <div className="flex items-center gap-2 sm:flex-col sm:items-center sm:gap-1 sm:w-24 flex-shrink-0">
          <span
            className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide"
            style={won
              ? { background: "#0a2a10", color: CR.win,  border: `1px solid ${CR.win}55`  }
              : { background: "#2a0a0a", color: CR.loss, border: `1px solid ${CR.loss}55` }}
          >
            {won ? "Vitória" : "Derrota"}
          </span>
          <span className="font-mono font-black text-[13px]" style={{ color: won ? CR.win : CR.loss }}>
            {battle.crowns}–{battle.opponent_crowns}
          </span>
          <span className="font-mono text-[11px] font-semibold flex items-center gap-0.5"
            style={{ color: tc >= 0 ? CR.win : CR.loss }}>
            {tc >= 0 ? "+" : ""}{tc}<Trophy size={9} style={{ color: CR.gold }} />
          </span>
        </div>

        {/* Meu deck */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 mb-1">
            <ElixirGem cost={battle.my_elixir_avg.toFixed(1)} className="text-[9px]" />
          </div>
          <div className="flex flex-wrap gap-1">
            {battle.my_deck.map((c, i) => <SmallCard key={`${c.id}-${i}`} card={c} />)}
          </div>
        </div>

        <Swords size={11} className="hidden sm:block flex-shrink-0" style={{ color: CR.text3 }} />

        {/* Adversário */}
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function StatBox({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div
      className="rounded-xl p-3 text-center"
      style={{ background: CR.bgDeep, border: `1.5px solid ${CR.border}55` }}
    >
      <p className="text-lg sm:text-xl font-black tabular-nums leading-tight" style={{ color }}>{value}</p>
      <p className="text-[10px] mt-0.5 leading-tight" style={{ color: CR.text3 }}>{label}</p>
    </div>
  );
}

function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ background: CR.bg, border: `2px solid ${CR.border}` }}
    >
      <div
        className="px-4 py-3 flex items-center justify-between"
        style={{
          background: "linear-gradient(90deg, #1565c0, #0d47a1)",
          borderBottom: `2px solid ${CR.border}`,
        }}
      >
        <h2 className="font-black text-[15px]" style={{ color: CR.text }}>{title}</h2>
        {aside && <div style={{ color: CR.text3 }}>{aside}</div>}
      </div>
      <div className="p-4">{children}</div>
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
      date:     new Date(s.collected_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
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

      {/* Busca */}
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

          {/* ── HEADER PERFIL ─────────────────────────────────────────────────── */}
          <div
            className="rounded-2xl overflow-hidden"
            style={{ background: CR.bg, border: `2px solid ${CR.border}`, boxShadow: `0 0 24px ${CR.border}44` }}
          >
            {/* Banner superior */}
            <div className="px-4 pt-4 pb-3 sm:px-5 sm:pt-5" style={{ background: CR.header }}>
              <div className="flex items-start gap-3 sm:gap-4">

                {/* Avatar */}
                <div className="relative flex-shrink-0">
                  <div
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden flex items-center justify-center"
                    style={{
                      border: `3px solid ${CR.border}`,
                      boxShadow: `0 0 20px ${CR.border}88`,
                      background: CR.bgDeep,
                      backgroundImage: data.profile_icon_url ? `url(${data.profile_icon_url})` : undefined,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }}
                  >
                    {!data.profile_icon_url && <Crown size={26} style={{ color: CR.border }} />}
                  </div>
                  {/* King level */}
                  <div
                    className="absolute -bottom-1.5 -right-1.5 rounded-lg px-2 py-0.5 text-[11px] font-black leading-none"
                    style={{ background: CR.border, color: CR.bgDeep, border: `1.5px solid ${CR.borderSub}` }}
                  >
                    {data.level}
                  </div>
                </div>

                {/* Nome + badges */}
                <div className="flex-1 min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black truncate leading-tight" style={{ color: CR.text }}>
                    {data.name}
                  </h1>
                  <p className="font-mono text-[11px] mb-2" style={{ color: CR.text3 }}>{data.tag}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.arena?.name && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ background: `${CR.border}22`, color: CR.goldTxt, border: `1px solid ${CR.border}66` }}>
                        {data.arena.name}
                      </span>
                    )}
                    {data.clan && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{ background: "#ffffff18", color: CR.text2, border: "1px solid #ffffff30" }}>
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

                {/* Troféus */}
                <div className="text-right flex-shrink-0">
                  <div className="flex items-center gap-1.5 justify-end">
                    <Trophy size={18} style={{ color: CR.gold }} />
                    <span className="text-2xl sm:text-4xl font-black tabular-nums" style={{ color: CR.goldTxt }}>
                      {data.trophies.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: CR.text3 }}>
                    Máx: {data.best_trophies.toLocaleString()}
                  </p>
                  {data.legendary_trophies > 0 && (
                    <p className="text-[11px]" style={{ color: RARITY.legendary.label }}>
                      {data.legendary_trophies.toLocaleString()} lendários
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Barra win rate */}
            <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center gap-2 sm:gap-3"
              style={{ background: CR.bgDark, borderTop: `2px solid ${CR.border}55` }}>
              <span className="text-[10px] uppercase tracking-wider font-bold flex-shrink-0"
                style={{ color: CR.text3 }}>Ladder</span>
              <div className="flex-1 h-2.5 rounded-full overflow-hidden min-w-[60px]"
                style={{ background: CR.bgDeep }}>
                <div className="h-full rounded-full"
                  style={{
                    width: `${data.ladder_summary.win_rate * 100}%`,
                    background: data.ladder_summary.win_rate >= 0.5
                      ? `linear-gradient(90deg, #1b5e20, ${CR.win})`
                      : `linear-gradient(90deg, #7f0000, ${CR.loss})`,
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

          {/* ── STATS ─────────────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatBox label="Win Rate"  value={`${(data.win_rate * 100).toFixed(1)}%`}          color={CR.win}   />
            <StatBox label="Vitórias"  value={data.wins.toLocaleString()}                       color="#90caf9"  />
            <StatBox label="Batalhas"  value={data.battle_count.toLocaleString()}                color={CR.text2} />
            <StatBox label="3-Coroas"  value={`${(data.three_crown_rate * 100).toFixed(0)}%`}   color={CR.goldTxt} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatBox label="Melhor challenge"   value={`${data.challenge_max_wins ?? 0} wins`}                  color={CR.elixir}   />
            <StatBox label="Cards de challenge" value={(data.challenge_cards_won ?? 0).toLocaleString()}         color={CR.win}      />
            <StatBox label="Doações totais"     value={(data.total_donations ?? 0).toLocaleString()}             color={CR.goldTxt}  />
            <StatBox label="Cards no máx"       value={`${data.cards_maxed} / ${data.cards_owned}`}             color={CR.win}      />
          </div>

          {/* ── DECK ATUAL ────────────────────────────────────────────────────── */}
          {data.current_deck?.length > 0 && (
            <Panel
              title="Deck Atual"
              aside={deckElixir && (
                <div className="flex items-center gap-1">
                  <Zap size={13} style={{ color: CR.elixir }} />
                  <span className="font-black text-[14px]" style={{ color: CR.elixir }}>{deckElixir}</span>
                </div>
              )}
            >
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
                  style={{ borderTop: `1px solid ${CR.border}44` }}>
                  <span className="text-[11px]" style={{ color: CR.text3 }}>Carta favorita:</span>
                  {data.favourite_card.icon_url && (
                    <div
                      className="w-7 h-7 rounded flex-shrink-0"
                      style={{
                        border: `1.5px solid ${rStyle(data.favourite_card.rarity).border}`,
                        background: rStyle(data.favourite_card.rarity).bg,
                        backgroundImage: `url(${data.favourite_card.icon_url})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                  )}
                  <span className="text-[12px] font-bold"
                    style={{ color: rStyle(data.favourite_card.rarity).label }}>
                    {data.favourite_card.name}
                  </span>
                </div>
              )}
            </Panel>
          )}

          {/* ── TEMPORADAS ────────────────────────────────────────────────────── */}
          {data.league_stats && (data.league_stats.current_season || data.league_stats.best_season) && (
            <Panel title="Temporadas">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: "Atual",    s: data.league_stats.current_season,  color: CR.win      },
                  { label: "Anterior", s: data.league_stats.previous_season, color: CR.text2    },
                  { label: "Melhor",   s: data.league_stats.best_season,     color: CR.goldTxt  },
                ].filter(x => x.s).map(({ label, s, color }) => (
                  <div key={label} className="rounded-xl p-3 text-center"
                    style={{ background: CR.bgDeep, border: `1.5px solid ${color}55` }}>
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

          {/* ── CONQUISTAS ────────────────────────────────────────────────────── */}
          {data.badges?.length > 0 && (
            <Panel
              title="Conquistas"
              aside={<span className="text-[12px]">({data.badges.length})</span>}
            >
              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2 sm:gap-3">
                {data.badges.map((badge, i) => {
                  const pct   = badge.progress != null && badge.target
                    ? Math.round((badge.progress / badge.target) * 100) : null;
                  const isMax = badge.level != null && badge.max_level != null
                    && badge.level >= badge.max_level;
                  return (
                    <div key={i} className="group relative flex flex-col items-center gap-1">
                      {/* Badge frame — background-image para preenchimento total */}
                      <div
                        className="rounded-lg flex-shrink-0"
                        style={{
                          width: 46, height: 46,
                          background: CR.bgDeep,
                          backgroundImage: badge.icon_url ? `url(${badge.icon_url})` : undefined,
                          backgroundSize: "contain",
                          backgroundPosition: "center",
                          backgroundRepeat: "no-repeat",
                          border: `1.5px solid ${isMax ? CR.border : CR.border + "44"}`,
                          boxShadow: isMax ? `0 0 10px ${CR.border}88` : undefined,
                        }}
                      />
                      {badge.level != null && (
                        <span className="text-[8px] font-black tabular-nums leading-none"
                          style={{ color: isMax ? CR.goldTxt : CR.text3 }}>
                          {badge.level}{badge.max_level ? `/${badge.max_level}` : ""}
                        </span>
                      )}
                      {pct != null && (
                        <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: CR.bgDeep }}>
                          <div className="h-full rounded-full"
                            style={{ width: `${Math.min(pct, 100)}%`,
                                     background: isMax ? CR.border : "#1976d2" }} />
                        </div>
                      )}

                      {/* Tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 pointer-events-none
                        opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        <div className="rounded-xl px-3 py-2 text-[10px] shadow-xl"
                          style={{ background: CR.bgDeep, border: `1px solid ${CR.border}44`, color: CR.text }}>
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

          {/* ── COLEÇÃO DE CARTAS ─────────────────────────────────────────────── */}
          {data.card_collection?.length > 0 && (
            <Panel
              title="Coleção de Cartas"
              aside={
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span style={{ color: CR.goldTxt }}>{data.cards_maxed} maxadas</span>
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
                  className="w-full mt-4 py-2 rounded-xl text-[12px] font-bold"
                  style={{ background: CR.bgDark, color: CR.text2, border: `1.5px solid ${CR.border}55` }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = CR.border)}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = CR.border + "55")}
                >
                  {showAllCards ? "Mostrar menos" : `Ver todas (${data.card_collection.length})`}
                </button>
              )}
            </Panel>
          )}

          {/* ── CARTAS MAIS USADAS ────────────────────────────────────────────── */}
          {data.top_cards_used.length > 0 && (
            <Panel title="Cartas Mais Usadas">
              <div className="flex flex-wrap gap-2">
                {data.top_cards_used.map((card) => (
                  <div key={card.id}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl w-16 cursor-default"
                    style={{ background: CR.bgDeep, border: `1.5px solid ${CR.border}44` }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = CR.border)}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = CR.border + "44")}>
                    <div
                      className="w-10 h-10 rounded-lg flex-shrink-0"
                      style={{
                        background: "#1a2a40",
                        border: `1.5px solid ${CR.border}55`,
                        backgroundImage: card.icon_url ? `url(${card.icon_url})` : undefined,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    />
                    <p className="text-[8px] text-center leading-tight font-semibold line-clamp-2"
                      style={{ color: CR.text3 }}>{card.name}</p>
                    <span className="text-[9px] font-bold" style={{ color: CR.text3 }}>{card.uses}×</span>
                    {card.global_wr != null && <WinRateCell wr={card.global_wr} />}
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* ── EVOLUÇÃO DE TROFÉUS ───────────────────────────────────────────── */}
          {progressionData.length >= 2 && (
            <Panel
              title="Evolução de Troféus"
              aside={<span className="text-[11px]">{progressionData.length} snapshots</span>}
            >
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={progressionData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trophyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={CR.gold} stopOpacity={0.5} />
                      <stop offset="95%" stopColor={CR.gold} stopOpacity={0}   />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={CR.bgDeep} />
                  <XAxis dataKey="date" stroke={CR.bgDeep} tick={{ fill: CR.text3, fontSize: 10 }} />
                  <YAxis stroke={CR.bgDeep} tick={{ fill: CR.text3, fontSize: 11 }}
                    tickFormatter={v => (v as number).toLocaleString()} domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{ background: CR.bgDeep, border: `1.5px solid ${CR.border}`, borderRadius: 10 }}
                    formatter={(v: unknown) => [(v as number).toLocaleString(), "Troféus"]}
                    labelStyle={{ color: CR.text3 }} itemStyle={{ color: CR.goldTxt }}
                  />
                  <Area type="monotone" dataKey="trophies" name="Troféus"
                    stroke={CR.gold} strokeWidth={2.5} fill="url(#trophyGrad)"
                    dot={{ fill: CR.gold, r: 3 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </Panel>
          )}

          {/* ── BATALHAS RECENTES ─────────────────────────────────────────────── */}
          <div className="rounded-2xl overflow-hidden"
            style={{ background: CR.bg, border: `2px solid ${CR.border}` }}>
            <div
              className="flex items-center justify-between px-4 py-3.5"
              style={{
                background: "linear-gradient(90deg, #1565c0, #0d47a1)",
                borderBottom: `2px solid ${CR.border}`,
              }}
            >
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
