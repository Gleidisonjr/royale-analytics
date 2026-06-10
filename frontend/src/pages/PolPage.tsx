import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy, Users, Star, Shield, Crown,
  ChevronRight, X, Sword, BarChart2, Layers,
} from "lucide-react";
import { polApi, playerApi, adminApi, type PolPlayer, type PolSummary } from "../lib/api";

// ─── League styling ────────────────────────────────────────────────────────

const TIER_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  "Master":            { bg: "#f5f3ff", text: "#6d28d9", border: "#c4b5fd" },
  "Prata":          { bg: "#f1f5f9", text: "#475569", border: "#cbd5e1" },
  "Ouro":           { bg: "#fefce8", text: "#a16207", border: "#fde047" },
  "Mestre":         { bg: "#f5f3ff", text: "#6d28d9", border: "#c4b5fd" },
  "Campeão":        { bg: "#fff1f2", text: "#be123c", border: "#fda4af" },
  "Grande Campeão": { bg: "#fdf2f8", text: "#9d174d", border: "#f9a8d4" },
  "Não classificado": { bg: "#f9fafb", text: "#9ca3af", border: "#e5e7eb" },
};

function LeagueBadge({ name, tier }: { name: string; tier: string }) {
  const c = TIER_COLORS[tier] || TIER_COLORS["Não classificado"];
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
      style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}
    >
      {name}
    </span>
  );
}

// ─── Debug Panel (mostrado enquanto não há dados ranqueados) ────────────────

function RankedDebugPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ["ranked-debug"],
    queryFn:  adminApi.rankedDebug,
    staleTime: 60 * 1000,
  });

  return (
    <div className="mb-6 p-5 rounded-xl border-2 border-dashed" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
      <p className="text-[13px] font-semibold mb-1" style={{ color: "var(--text-1)" }}>
        Modo Rankeado — sem dados ainda
      </p>
      <p className="text-[12px] mb-4" style={{ color: "var(--text-3)" }}>
        O ranking popula conforme jogadores ranqueados são coletados (requer 15k troféus no Caminho dos Troféus para entrar no modo rankeado).
      </p>

      {isLoading ? (
        <p className="text-[11px]" style={{ color: "var(--text-3)" }}>Verificando status da API...</p>
      ) : data ? (
        <div className="space-y-3">
          {/* DB stats */}
          <div className="flex gap-4 flex-wrap">
            <div className="px-3 py-2 rounded-lg" style={{ background: "#fff", border: "1px solid var(--border)" }}>
              <p className="text-[11px]" style={{ color: "var(--text-3)" }}>Jogadores no DB</p>
              <p className="text-[16px] font-bold" style={{ color: "var(--text-1)" }}>{data.db?.total_players?.toLocaleString() ?? "—"}</p>
            </div>
            <div className="px-3 py-2 rounded-lg" style={{ background: "#fff", border: "1px solid var(--border)" }}>
              <p className="text-[11px]" style={{ color: "var(--text-3)" }}>Com dados ranqueados</p>
              <p className="text-[16px] font-bold" style={{ color: data.db?.ranked_players > 0 ? "#10b981" : "#ef4444" }}>
                {data.db?.ranked_players?.toLocaleString() ?? "—"}
              </p>
            </div>
          </div>

          {/* API probe */}
          <div>
            <p className="text-[11px] font-semibold mb-1.5" style={{ color: "var(--text-2)" }}>Status dos endpoints da API Supercell:</p>
            <div className="space-y-1">
              {data.api_probe && Object.entries(data.api_probe as Record<string, any>).map(([url, res]: [string, any]) => {
                const path = url.replace("https://api.clashroyale.com/v1", "");
                const ok = res.status === 200;
                return (
                  <div key={url} className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono px-1.5 py-0.5 rounded" style={{
                      background: ok ? "#dcfce7" : "#fee2e2",
                      color: ok ? "#15803d" : "#dc2626",
                    }}>
                      {res.status ?? "ERR"}
                    </span>
                    <span style={{ color: "var(--text-2)" }}>{path}</span>
                    {ok && <span style={{ color: "var(--text-3)" }}>({res.items_count} itens)</span>}
                    {!ok && res.error && <span style={{ color: "#ef4444" }}>{res.error}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ─── League filter buttons ─────────────────────────────────────────────────

const LEAGUE_FILTERS = [
  { label: "Todos",           tier: null },
  { label: "Master",          tier: "Master" },
  { label: "Campeão",         tier: "Campeão" },
  { label: "Grande Campeão",  tier: "Grande Campeão" },
  { label: "Campeão Real",    tier: "Campeão Real" },
  { label: "Campeão Supremo", tier: "Campeão Supremo" },
] as const;

// ─── Player Modal ──────────────────────────────────────────────────────────

function PlayerModal({ tag, onClose }: { tag: string; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["player", tag],
    queryFn: () => playerApi.get(tag),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(15,20,25,0.45)", backdropFilter: "blur(3px)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.18 }}
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6"
        style={{ background: "#fff", border: "1px solid var(--border)" }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <h3 className="text-[17px] font-bold" style={{ color: "var(--text-1)" }}>
            Perfil do Jogador
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg transition-colors hover:bg-gray-100"
            style={{ color: "var(--text-3)" }}
          >
            <X size={16} />
          </button>
        </div>

        {isLoading && (
          <div className="py-12 flex justify-center">
            <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {isError && (
          <p className="py-8 text-center text-sm" style={{ color: "var(--text-3)" }}>
            Não foi possível carregar o perfil deste jogador.
          </p>
        )}

        {data && (
          <div className="space-y-5">
            {/* Header */}
            <div className="flex items-start gap-4 p-4 rounded-xl" style={{ background: "var(--surface-2)" }}>
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: "linear-gradient(135deg, var(--purple), var(--purple-hi))" }}
              >
                <Crown size={20} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold truncate" style={{ color: "var(--text-1)" }}>{data.name}</p>
                <p className="text-[12px] font-mono" style={{ color: "var(--text-3)" }}>{data.tag}</p>
                {data.clan && (
                  <p className="text-[12px] mt-0.5" style={{ color: "var(--text-2)" }}>
                    Clã: <span className="font-medium">{data.clan.name}</span>
                  </p>
                )}
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-[20px] font-bold" style={{ color: "var(--purple)" }}>{data.trophies > 0 ? data.trophies.toLocaleString() : `#${data.rank}`}</p>
                <p className="text-[11px]" style={{ color: "var(--text-3)" }}>{data.trophies > 0 ? "troféus" : "ranking global"}</p>
              </div>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Vitórias",    value: data.wins.toLocaleString(),     color: "var(--green)" },
                { label: "Derrotas",    value: data.losses.toLocaleString(),   color: "var(--red)" },
                { label: "Win Rate",    value: `${(data.win_rate * 100).toFixed(1)}%`, color: "var(--purple)" },
                { label: "Batalhas",   value: data.battle_count.toLocaleString(), color: "var(--text-1)" },
                { label: "Melhor",      value: data.best_trophies.toLocaleString(), color: "var(--amber)" },
                { label: "Coroas 3×",   value: data.three_crown_wins.toLocaleString(), color: "var(--text-2)" },
                { label: "Nível",       value: data.level.toLocaleString(),    color: "var(--text-2)" },
                { label: "Máx. cartas", value: (data.cards_maxed ?? "—").toString(), color: "var(--text-2)" },
              ].map(s => (
                <div key={s.label} className="p-3 rounded-xl text-center" style={{ background: "var(--surface-2)" }}>
                  <p className="text-[18px] font-bold" style={{ color: s.color }}>{s.value}</p>
                  <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>{s.label}</p>
                </div>
              ))}
            </div>

            {/* Recent battles */}
            {data.recent_battles && data.recent_battles.length > 0 && (
              <div>
                <p className="text-[13px] font-semibold mb-2" style={{ color: "var(--text-2)" }}>Batalhas Recentes</p>
                <div className="space-y-2">
                  {data.recent_battles.slice(0, 5).map((b, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                      style={{ background: "var(--surface-2)", borderLeft: `3px solid ${b.result === "win" ? "var(--green)" : "var(--red)"}` }}
                    >
                      <span
                        className="text-[11px] font-bold uppercase px-2 py-0.5 rounded"
                        style={{
                          background: b.result === "win" ? "#dcfce7" : "#fee2e2",
                          color: b.result === "win" ? "var(--green)" : "var(--red)",
                        }}
                      >
                        {b.result === "win" ? "VIT" : "DER"}
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {b.my_deck.slice(0, 4).map(c => (
                          <img key={c.id} src={c.icon_url} alt={c.name} title={c.name}
                               className="w-6 h-7 object-contain rounded"
                               onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                        ))}
                      </div>
                      <div className="ml-auto text-right flex-shrink-0">
                        <p className="text-[12px] font-semibold" style={{ color: "var(--text-1)" }}>
                          {b.crowns} – {b.opponent_crowns}
                        </p>
                        <p className="text-[10px]" style={{ color: "var(--text-3)" }}>
                          {b.trophy_change > 0 ? "+" : ""}{b.trophy_change}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}

// ─── Deck preview ──────────────────────────────────────────────────────────

function DeckPreview({ cards }: { cards: { id: string; name: string; icon_url: string }[] }) {
  return (
    <div className="flex items-center gap-0.5">
      {cards.slice(0, 4).map(c => (
        <img key={c.id} src={c.icon_url} alt={c.name} title={c.name}
             className="w-7 h-8 object-contain rounded"
             onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
      ))}
      {cards.length > 4 && (
        <span className="text-[10px] ml-0.5" style={{ color: "var(--text-3)" }}>+{cards.length - 4}</span>
      )}
    </div>
  );
}

// ─── Summary bar ───────────────────────────────────────────────────────────

function SummaryBar({ data }: { data: PolSummary }) {
  const topLeague = data.leagues[0];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
      {[
        {
          label: "Jogadores Rankeados",
          value: data.total_ranked.toLocaleString(),
          icon: Users, color: "var(--purple)",
        },
        {
          label: "Ligas Ativas",
          value: data.leagues.length.toString(),
          icon: Shield, color: "var(--amber)",
        },
        {
          label: "Liga Mais Alta",
          value: topLeague?.league_name ?? "—",
          icon: Crown, color: "var(--green)",
        },
        {
          label: "Mais Populares",
          value: data.leagues.slice(-1)[0]?.league_name ?? "—",
          icon: Star, color: "var(--text-2)",
        },
      ].map(s => (
        <div key={s.label}
             className="flex items-center gap-3 p-4 rounded-xl"
             style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
               style={{ background: "var(--surface-2)" }}>
            <s.icon size={16} style={{ color: s.color }} />
          </div>
          <div className="min-w-0">
            <p className="text-[16px] font-bold truncate" style={{ color: "var(--text-1)" }}>{s.value}</p>
            <p className="text-[11px]" style={{ color: "var(--text-3)" }}>{s.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── League distribution chart ─────────────────────────────────────────────

function LeagueDistribution({ data }: { data: PolSummary }) {
  const max = Math.max(...data.leagues.map(l => l.total_players));

  return (
    <div className="p-5 rounded-xl mb-6" style={{ background: "#fff", border: "1px solid var(--border)" }}>
      <p className="text-[14px] font-semibold mb-4" style={{ color: "var(--text-1)" }}>
        Distribuição por Liga
      </p>
      <div className="space-y-2.5">
        {[...data.leagues].reverse().map(l => {
          const c = TIER_COLORS[l.tier] || TIER_COLORS["Não classificado"];
          const barWidth = max > 0 ? (l.total_players / max) * 100 : 0;
          return (
            <div key={l.league} className="flex items-center gap-3">
              <div className="w-28 flex-shrink-0">
                <LeagueBadge name={l.league_name} tier={l.tier} />
              </div>
              <div className="flex-1 relative h-6 rounded-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                  style={{ width: `${barWidth}%`, background: c.border, opacity: 0.7 }}
                />
                <span className="absolute inset-0 flex items-center justify-end pr-2 text-[11px] font-semibold" style={{ color: "var(--text-2)" }}>
                  {l.total_players.toLocaleString()} ({l.pct}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Leaderboard tab ───────────────────────────────────────────────────────

function LeaderboardTab({
  leagueFilter,
  onPlayerClick,
}: {
  leagueFilter: string | null;
  onPlayerClick: (tag: string) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["pol-leaderboard", leagueFilter],
    queryFn: () => polApi.leaderboard({ tier: leagueFilter ?? undefined, limit: 50 }),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="py-16 flex justify-center">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const players = data?.players ?? [];

  if (!players.length) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--text-3)" }}>
        Nenhum jogador encontrado para este filtro.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl" style={{ border: "1px solid var(--border)" }}>
      <table className="w-full text-[13px]">
        <thead>
          <tr style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)" }}>
            {["#", "Jogador", "Liga", "Temporada", "Troféus", "Win Rate", "Deck", ""].map(h => (
              <th key={h} className="px-3 py-3 text-left font-semibold text-[11px] uppercase tracking-wide"
                  style={{ color: "var(--text-3)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {players.map((p: PolPlayer) => (
            <tr
              key={p.tag}
              className="transition-colors cursor-pointer"
              style={{ borderBottom: "1px solid var(--border)" }}
              onClick={() => onPlayerClick(p.tag)}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--purple-light)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
            >
              <td className="px-3 py-3 font-bold" style={{ color: "var(--text-3)", width: 40 }}>
                {p.rank <= 3 ? (
                  <span style={{ color: p.rank === 1 ? "#f59e0b" : p.rank === 2 ? "#94a3b8" : "#cd7c2f" }}>
                    {p.rank === 1 ? "🥇" : p.rank === 2 ? "🥈" : "🥉"}
                  </span>
                ) : p.rank}
              </td>
              <td className="px-3 py-3">
                <div className="flex items-center gap-2">
                  {p.favourite_card_icon ? (
                    <img src={p.favourite_card_icon} alt={p.favourite_card_name ?? ""} className="w-7 h-8 object-contain"
                         onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  ) : (
                    <div className="w-7 h-8 rounded flex items-center justify-center" style={{ background: "var(--surface-2)" }}>
                      <Sword size={12} style={{ color: "var(--text-3)" }} />
                    </div>
                  )}
                  <div>
                    <p className="font-semibold leading-tight" style={{ color: "var(--text-1)" }}>{p.name}</p>
                    <p className="text-[10px] font-mono" style={{ color: "var(--text-3)" }}>{p.tag}</p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3">
                <LeagueBadge name={p.pol_last_league_name} tier={p.pol_tier} />
              </td>
              <td className="px-3 py-3 font-semibold" style={{ color: "var(--text-1)" }}>
                {p.season_best > 0 ? p.season_best.toLocaleString() : "—"}
              </td>
              <td className="px-3 py-3" style={{ color: "var(--text-2)" }}>
                {p.trophies > 0 ? p.trophies.toLocaleString() : "—"}
              </td>
              <td className="px-3 py-3">
                <span style={{ color: p.win_rate >= 55 ? "var(--green)" : p.win_rate < 45 ? "var(--red)" : "var(--amber)" }}
                      className="font-semibold">
                  {p.win_rate}%
                </span>
              </td>
              <td className="px-3 py-3">
                <DeckPreview cards={p.deck_cards} />
              </td>
              <td className="px-3 py-3">
                <ChevronRight size={14} style={{ color: "var(--text-3)" }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-4 py-2.5 flex items-center justify-between" style={{ borderTop: "1px solid var(--border)", background: "var(--surface-2)" }}>
        <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
          Mostrando {players.length} de {data?.total?.toLocaleString() ?? "…"} jogadores
        </span>
      </div>
    </div>
  );
}

// ─── Top Cards tab ─────────────────────────────────────────────────────────

function TopCardsTab({ leagueFilter }: { leagueFilter: string | null }) {
  const { data, isLoading } = useQuery({
    queryKey: ["pol-top-cards", leagueFilter],
    queryFn: () => polApi.topCards({ tier: leagueFilter ?? undefined, limit: 20 }),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="py-16 flex justify-center">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const cards = data?.cards ?? [];
  const maxUsage = Math.max(...cards.map(c => c.usage_count), 1);

  return (
    <div className="grid gap-2">
      {cards.map((c, i) => (
        <div key={c.card_id} className="flex items-center gap-3 px-4 py-2.5 rounded-xl"
             style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <span className="w-5 text-[12px] font-bold text-right flex-shrink-0" style={{ color: "var(--text-3)" }}>{i + 1}</span>
          {c.icon_url ? (
            <img src={c.icon_url} alt={c.card_name} className="w-8 h-9 object-contain flex-shrink-0"
                 onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
          ) : (
            <div className="w-8 h-9 flex items-center justify-center rounded" style={{ background: "var(--surface-2)" }}>
              <Sword size={12} style={{ color: "var(--text-3)" }} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <p className="text-[13px] font-semibold truncate" style={{ color: "var(--text-1)" }}>{c.card_name}</p>
              <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "var(--surface-2)", color: "var(--text-3)" }}>
                {c.elixir}💧
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${(c.usage_count / maxUsage) * 100}%`,
                  background: "linear-gradient(90deg, var(--purple), var(--purple-hi))",
                }}
              />
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[13px] font-bold" style={{ color: "var(--purple)" }}>{c.usage_pct}%</p>
            <p className="text-[10px]" style={{ color: "var(--text-3)" }}>{c.usage_count.toLocaleString()}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Top Decks tab ─────────────────────────────────────────────────────────

function TopDecksTab({ leagueFilter }: { leagueFilter: string | null }) {
  const { data, isLoading } = useQuery({
    queryKey: ["pol-top-decks", leagueFilter],
    queryFn: () => polApi.topDecks({ tier: leagueFilter ?? undefined, limit: 15 }),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="py-16 flex justify-center">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const decks = data?.decks ?? [];

  return (
    <div className="grid gap-3">
      {decks.map((d, i) => (
        <div key={d.deck_key} className="p-4 rounded-xl"
             style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="flex items-start justify-between gap-4 mb-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold"
                    style={{ background: "var(--purple-light)", color: "var(--purple)" }}>
                {i + 1}
              </span>
              <div>
                <p className="text-[12px] font-semibold" style={{ color: "var(--text-2)" }}>
                  {d.usage_pct}% uso · {d.usage_count.toLocaleString()} decks
                </p>
                <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
                  Elixir médio: {d.avg_elixir} · Troféus médios: {d.avg_trophies.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {d.deck_cards.map(c => (
              <div key={c.id} className="flex flex-col items-center gap-0.5">
                <img src={c.icon_url} alt={c.name} title={c.name}
                     className="w-10 h-11 object-contain rounded"
                     onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                <span className="text-[9px]" style={{ color: "var(--text-3)" }}>{c.elixir}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Main PolPage ───────────────────────────────────────────────────────────

type PolTab = "ranking" | "cards" | "decks";

export function PolPage() {
  const [activeTab, setActiveTab]   = useState<PolTab>("ranking");
  const [tierFilter, setTierFilter] = useState<string | null>(null);
  const [playerTag,  setPlayerTag]  = useState<string | null>(null);

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["pol-summary"],
    queryFn:  polApi.summary,
    staleTime: 5 * 60 * 1000,
  });

  const tierParam: string | null = (() => {
    if (!tierFilter) return null;
    const found = LEAGUE_FILTERS.find(f => f.label === tierFilter);
    return (found && "tier" in found && found.tier) ? found.tier as string : null;
  })();

  const TABS: { id: PolTab; label: string; icon: React.ElementType }[] = [
    { id: "ranking", label: "Ranking",    icon: Trophy },
    { id: "cards",   label: "Top Cartas", icon: BarChart2 },
    { id: "decks",   label: "Top Decks",  icon: Layers },
  ];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: "linear-gradient(135deg, #f59e0b, #d97706)" }}
        >
          <Trophy size={18} className="text-white" />
        </div>
        <div>
          <h1 className="text-[22px] font-bold" style={{ color: "var(--text-1)" }}>
            Ranqueado
          </h1>
          <p className="text-[13px]" style={{ color: "var(--text-3)" }}>
            Modo Rankeado · Ligas Master → Campeão Supremo
          </p>
        </div>
      </div>

      {/* Summary bar */}
      {summaryLoading ? (
        <div className="py-8 flex justify-center">
          <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : summary?.available ? (
        <>
          <SummaryBar data={summary} />
          <LeagueDistribution data={summary} />
        </>
      ) : (
        <RankedDebugPanel />
      )}

      {/* League filter */}
      <div className="flex items-center gap-2 flex-wrap mb-5">
        {LEAGUE_FILTERS.map(f => {
          const isAll = !("tier" in f) || f.tier === null;
          const active = tierFilter === f.label || (isAll && tierFilter === null);
          return (
            <button
              key={f.label}
              onClick={() => setTierFilter(isAll ? null : f.label)}
              className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all"
              style={active ? {
                background: "var(--purple)",
                color: "#fff",
              } : {
                background: "#fff",
                color: "var(--text-2)",
                border: "1px solid var(--border)",
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl mb-5"
           style={{ background: "var(--surface-2)", width: "fit-content" }}>
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-medium transition-all"
            style={activeTab === t.id ? {
              background: "#fff",
              color: "var(--purple)",
              boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
            } : {
              color: "var(--text-2)",
            }}
          >
            <t.icon size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
        >
          {activeTab === "ranking" && (
            <LeaderboardTab
              leagueFilter={tierParam}
              onPlayerClick={tag => setPlayerTag(tag)}
            />
          )}
          {activeTab === "cards" && <TopCardsTab leagueFilter={tierParam} />}
          {activeTab === "decks" && <TopDecksTab leagueFilter={tierParam} />}
        </motion.div>
      </AnimatePresence>

      {/* Player modal */}
      <AnimatePresence>
        {playerTag && (
          <PlayerModal
            tag={playerTag}
            onClose={() => setPlayerTag(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
