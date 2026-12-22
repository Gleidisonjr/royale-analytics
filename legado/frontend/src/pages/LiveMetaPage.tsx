import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Radio, Trophy, Zap, Users, TrendingUp, RefreshCw } from "lucide-react";
import { liveApi, type LiveTopCard, type LiveTopDeck } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";
import { CardImage, DeckRow } from "../components/ui/CardImage";
import { ElixirGem } from "../components/ui/ElixirGem";
import { RarityBadge } from "../components/ui/RarityBadge";

const HOURS_OPTIONS = [
  { value: 24,  label: "24h" },
  { value: 48,  label: "48h" },
  { value: 168, label: "7d" },
];

const TROPHY_OPTIONS = [
  { value: 0,    label: "Todos" },
  { value: 5000, label: "5k+" },
  { value: 7000, label: "7k+" },
  { value: 9000, label: "9k+" },
];

const RARITY_COLORS: Record<string, string> = {
  Common:    "var(--text-3)",
  Rare:      "var(--green)",
  Epic:      "var(--purple)",
  Legendary: "var(--gold)",
  Champion:  "var(--red)",
};

function UsageBar({ pct, color = "var(--purple)" }: { pct: number; color?: string }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${Math.min(pct, 100)}%`, background: color }}
        />
      </div>
      <span className="text-[11px] font-medium w-10 text-right tabular-nums" style={{ color: "var(--text-2)" }}>
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}

function StatPill({ label, value, icon: Icon, color = "var(--purple)" }: {
  label: string; value: string | number; icon: React.ElementType; color?: string;
}) {
  return (
    <div className="card flex items-center gap-3 px-4 py-3">
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: color + "18" }}
      >
        <Icon size={18} style={{ color }} />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium truncate" style={{ color: "var(--text-3)" }}>{label}</p>
        <p className="text-[15px] font-bold tabular-nums" style={{ color: "var(--text-1)" }}>{value}</p>
      </div>
    </div>
  );
}

function TopCardsGrid({ cards }: { cards: LiveTopCard[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
      {cards.map((card, i) => (
        <div
          key={card.card_id}
          className="card flex flex-col items-center gap-2 p-3 text-center hover:border-[var(--purple)] transition-colors"
        >
          <div className="flex items-center justify-between w-full">
            <span
              className="text-[10px] font-bold tabular-nums"
              style={{ color: "var(--text-3)" }}
            >
              #{i + 1}
            </span>
            <RarityBadge rarity={card.rarity} />
          </div>
          <CardImage iconUrl={card.icon_url} name={card.card_name} elixir={card.elixir} size="lg" />
          <p className="text-[11px] font-semibold leading-tight" style={{ color: "var(--text-1)" }}>
            {card.card_name}
          </p>
          <UsageBar pct={card.usage_pct} color={RARITY_COLORS[card.rarity] ?? "var(--purple)"} />
        </div>
      ))}
    </div>
  );
}

function TopDecksTable({ decks }: { decks: LiveTopDeck[] }) {
  return (
    <div className="space-y-2">
      {decks.map((deck, i) => {
        const cards = (deck.deck_cards ?? deck.deck_ids.map((id, idx) => ({
          id: String(id),
          name: deck.deck_names[idx] ?? "",
          icon_url: "",
          elixir: 0,
          rarity: "",
        })));
        return (
          <div key={i} className="card p-3 hover:border-[var(--purple)] transition-colors">
            <div className="flex items-start gap-3">
              <span
                className="text-[12px] font-bold tabular-nums w-6 flex-shrink-0 mt-1"
                style={{ color: "var(--text-3)" }}
              >
                #{i + 1}
              </span>

              <div className="flex-1 min-w-0 space-y-2">
                <DeckRow cards={cards} size="sm" />

                <div className="flex flex-wrap items-center gap-3">
                  {deck.deck_elixir != null && (
                    <ElixirGem cost={deck.deck_elixir.toFixed(1)} />
                  )}
                  <span className="text-[11px]" style={{ color: "var(--text-2)" }}>
                    <span className="font-semibold" style={{ color: "var(--text-1)" }}>
                      {deck.avg_trophies.toLocaleString()}
                    </span>
                    {" "}troféus médios
                  </span>
                  {deck.avg_pol_league_name && (
                    <span className="text-[11px]" style={{ color: "var(--text-2)" }}>
                      Path of Legends:{" "}
                      <span className="font-semibold" style={{ color: "var(--gold)" }}>
                        {deck.avg_pol_league_name}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-shrink-0 text-right">
                <p className="text-[13px] font-bold tabular-nums" style={{ color: "var(--purple)" }}>
                  {deck.usage_pct.toFixed(1)}%
                </p>
                <p className="text-[10px]" style={{ color: "var(--text-3)" }}>
                  {deck.usage_count} jogadores
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PoLDistribution({ dist }: { dist: Record<string, number> }) {
  const total = Object.values(dist).reduce((a, b) => a + b, 0);
  if (!total) return null;

  const tiers = Object.entries(dist).filter(([, n]) => n > 0);
  const maxVal = Math.max(...tiers.map(([, n]) => n));

  return (
    <div className="card p-4">
      <h3 className="text-[13px] font-semibold mb-1" style={{ color: "var(--text-1)" }}>
        Path of Legends
      </h3>
      <p className="text-[11px] mb-3" style={{ color: "var(--text-3)" }}>
        Ranking competitivo do Clash Royale
      </p>
      <div className="space-y-1.5">
        {tiers.map(([league, count]) => (
          <div key={league} className="flex items-center gap-2">
            <span className="text-[10px] w-24 truncate" style={{ color: "var(--text-2)" }}>{league}</span>
            <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(count / maxVal) * 100}%`,
                  background: "var(--purple)",
                  opacity: 0.3 + 0.7 * (count / maxVal),
                }}
              />
            </div>
            <span className="text-[10px] tabular-nums w-8 text-right" style={{ color: "var(--text-3)" }}>
              {((count / total) * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LiveMetaPage() {
  const [hours, setHours]        = useState(48);
  const [minTrophies, setMinTrophies] = useState(0);
  const [tab, setTab]            = useState<"cards" | "decks">("cards");

  const params = { hours, min_trophies: minTrophies || undefined };

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["live-stats", hours, minTrophies],
    queryFn:  () => liveApi.stats(params),
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: cards, isLoading: cardsLoading } = useQuery({
    queryKey: ["live-cards", hours, minTrophies],
    queryFn:  () => liveApi.topCards({ ...params, limit: 30 }),
    refetchInterval: 5 * 60 * 1000,
  });

  const { data: decks, isLoading: decksLoading } = useQuery({
    queryKey: ["live-decks", hours, minTrophies],
    queryFn:  () => liveApi.topDecks({ ...params, limit: 25 }),
    refetchInterval: 5 * 60 * 1000,
  });

  const loading = statsLoading || (tab === "cards" ? cardsLoading : decksLoading);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <PageHeader
        title="Live Meta"
        description="Decks e cartas mais usados agora — dados coletados nas últimas horas via snapshots de jogadores."
      >
        <button
          className="btn-ghost flex items-center gap-1.5 text-[12px] px-3 py-1.5"
          onClick={() => refetchStats()}
        >
          <RefreshCw size={13} />
          Atualizar
        </button>
      </PageHeader>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-5">
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: "var(--surface-2)" }}>
          {HOURS_OPTIONS.map(o => (
            <button
              key={o.value}
              onClick={() => setHours(o.value)}
              className="px-3 py-1 rounded-md text-[12px] font-medium transition-colors"
              style={hours === o.value
                ? { background: "var(--purple)", color: "#fff" }
                : { color: "var(--text-2)" }
              }
            >
              {o.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 p-1 rounded-lg" style={{ background: "var(--surface-2)" }}>
          {TROPHY_OPTIONS.map(o => (
            <button
              key={o.value}
              onClick={() => setMinTrophies(o.value)}
              className="px-3 py-1 rounded-md text-[12px] font-medium transition-colors"
              style={minTrophies === o.value
                ? { background: "var(--purple)", color: "#fff" }
                : { color: "var(--text-2)" }
              }
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      {stats ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <StatPill
            label="Snapshots"
            value={stats.total_snapshots.toLocaleString()}
            icon={Users}
            color="var(--purple)"
          />
          <StatPill
            label="Troféus médios"
            value={stats.avg_trophies.toLocaleString()}
            icon={Trophy}
            color="var(--gold)"
          />
          <StatPill
            label="Elixir médio"
            value={stats.avg_elixir.toFixed(2)}
            icon={Zap}
            color="var(--elixir)"
          />
          <StatPill
            label="Janela"
            value={`${stats.hours_window}h`}
            icon={Radio}
            color="var(--blue)"
          />
        </div>
      ) : statsLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="card h-16 skeleton" />
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-5">
        <div>
          {/* Tabs */}
          <div className="flex gap-4 mb-4 border-b" style={{ borderColor: "var(--border)" }}>
            <button
              className={tab === "cards" ? "tab-active pb-2" : "tab-inactive pb-2"}
              onClick={() => setTab("cards")}
            >
              Top Cartas
            </button>
            <button
              className={tab === "decks" ? "tab-active pb-2" : "tab-inactive pb-2"}
              onClick={() => setTab("decks")}
            >
              Top Decks
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {[...Array(12)].map((_, i) => (
                <div key={i} className="card h-36 skeleton" />
              ))}
            </div>
          ) : tab === "cards" && cards?.length ? (
            <TopCardsGrid cards={cards} />
          ) : tab === "decks" && decks?.length ? (
            <TopDecksTable decks={decks} />
          ) : (
            <div className="card p-12 text-center">
              <TrendingUp size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-[14px]" style={{ color: "var(--text-2)" }}>
                Nenhum dado disponível para os filtros selecionados.
              </p>
              <p className="text-[12px] mt-1" style={{ color: "var(--text-3)" }}>
                Tente ampliar a janela de tempo ou reduzir o filtro de troféus.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar: PoL distribution */}
        <div className="space-y-4">
          {stats?.pol_league_distribution && (
            <PoLDistribution dist={stats.pol_league_distribution} />
          )}
        </div>
      </div>
    </div>
  );
}
