import { useParams, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Zap } from "lucide-react";
import { metaApi, matchupApi, decksApi } from "../lib/api";
import { EmptyState } from "../components/ui/EmptyState";

const RARITY_COLORS: Record<string, { text: string; bg: string }> = {
  Common:    { text: "#64748b", bg: "#f1f5f9" },
  Rare:      { text: "#d97706", bg: "#fef3c7" },
  Epic:      { text: "#9333ea", bg: "#f5f3ff" },
  Legendary: { text: "#ea580c", bg: "#fff7ed" },
  Champion:  { text: "#dc2626", bg: "#fff1f2" },
};

const RARITY_PT: Record<string, string> = {
  Common: "Comum", Rare: "Rara", Epic: "Épica",
  Legendary: "Lendária", Champion: "Campeã",
};

const QUADRANT_META: Record<string, { label: string; color: string; bg: string }> = {
  rising_star:    { label: "Rising Star",    color: "#22c55e", bg: "#f0fdf4" },
  meta_staple:    { label: "Meta Staple",    color: "#f59e0b", bg: "#fffbeb" },
  niche_pick:     { label: "Niche Pick",     color: "#94a3b8", bg: "var(--surface-2)" },
  underperformer: { label: "Underperformer", color: "#ef4444", bg: "#fff1f2" },
};

function tierOf(wr: number) {
  if (wr >= 0.55) return { tier: "S", color: "#f59e0b" };
  if (wr >= 0.52) return { tier: "A", color: "#22c55e" };
  if (wr >= 0.49) return { tier: "B", color: "#3b82f6" };
  if (wr >= 0.46) return { tier: "C", color: "#94a3b8" };
  return { tier: "D", color: "#ef4444" };
}

function wrColor(wr: number) {
  if (wr >= 0.52) return "#22c55e";
  if (wr >= 0.48) return "var(--text-1)";
  return "#ef4444";
}

export function CardDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: cards, isLoading: loadingCard } = useQuery({
    queryKey: ["meta-cards-all"],
    queryFn: () => metaApi.cards({ limit: 300 }),
    staleTime: 5 * 60 * 1000,
  });

  const { data: counters, isLoading: loadingCounters } = useQuery({
    queryKey: ["counters", id],
    queryFn: () => matchupApi.counters(id!),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const { data: allDecks } = useQuery({
    queryKey: ["decks-top-100"],
    queryFn: () => decksApi.top({ limit: 100 }),
    staleTime: 5 * 60 * 1000,
  });

  const card = cards?.find(c => c.card_id === id);
  const decks = (allDecks ?? []).filter(d => d.deck_cards.some(c => c.id === id)).slice(0, 6);

  if (!loadingCard && !card) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-[13px]"
          style={{ color: "var(--text-2)" }}
        >
          <ArrowLeft size={15} /> Voltar
        </button>
        <EmptyState
          title="Carta não encontrada"
          description="O ID desta carta não existe na base de dados."
        />
      </div>
    );
  }

  const tier = card ? tierOf(card.win_rate) : null;
  const quadrant = card?.quadrant ? QUADRANT_META[card.quadrant] : null;
  const rarity = card ? (RARITY_COLORS[card.rarity] ?? { text: "#94a3b8", bg: "var(--surface-2)" }) : null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">

      {/* Back */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-[13px] transition-colors"
        style={{ color: "var(--text-2)" }}
        onMouseEnter={e => (e.currentTarget.style.color = "var(--text-1)")}
        onMouseLeave={e => (e.currentTarget.style.color = "var(--text-2)")}
      >
        <ArrowLeft size={15} /> Voltar
      </button>

      {/* Card header */}
      {loadingCard ? (
        <div className="rounded-xl animate-pulse" style={{ background: "var(--surface)", height: 160 }} />
      ) : card && (
        <div
          className="flex flex-col sm:flex-row items-start sm:items-center gap-5 p-6 rounded-xl"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          {card.icon_url && (
            <img
              src={card.icon_url}
              alt={card.card_name}
              className="w-20 h-20 object-contain flex-shrink-0"
            />
          )}

          <div className="flex-1 min-w-0">
            {/* Name + badges */}
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h1 className="text-[22px] font-bold leading-tight" style={{ color: "var(--text-1)" }}>
                {card.card_name}
              </h1>
              {tier && (
                <span
                  className="px-2.5 py-0.5 rounded-full text-[12px] font-bold"
                  style={{ color: tier.color, border: `1.5px solid ${tier.color}` }}
                >
                  Tier {tier.tier}
                </span>
              )}
              {quadrant && (
                <span
                  className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                  style={{ color: quadrant.color, background: quadrant.bg }}
                >
                  {quadrant.label}
                </span>
              )}
            </div>

            {/* Elixir + rarity */}
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span
                className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold"
                style={{ background: "var(--purple-light)", color: "var(--purple)" }}
              >
                <Zap size={11} />
                {card.elixir}
              </span>
              {rarity && (
                <span
                  className="px-2.5 py-0.5 rounded-full text-[12px] font-medium"
                  style={{ color: rarity.text, background: rarity.bg }}
                >
                  {RARITY_PT[card.rarity] ?? card.rarity}
                </span>
              )}
            </div>

            {/* Stats row */}
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-[10px] uppercase tracking-widest font-semibold mb-0.5" style={{ color: "var(--text-3)" }}>
                  Win Rate
                </p>
                <p className="text-[26px] font-bold leading-none" style={{ color: wrColor(card.win_rate) }}>
                  {(card.win_rate * 100).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest font-semibold mb-0.5" style={{ color: "var(--text-3)" }}>
                  Usage Rate
                </p>
                <p className="text-[26px] font-bold leading-none" style={{ color: "var(--text-1)" }}>
                  {(card.usage_rate * 100).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest font-semibold mb-0.5" style={{ color: "var(--text-3)" }}>
                  Partidas
                </p>
                <p className="text-[26px] font-bold leading-none" style={{ color: "var(--text-1)" }}>
                  {card.games_played.toLocaleString("pt-BR")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Counters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CounterPanel
          title="Quem bate nessa carta"
          cards={counters?.beaten_by ?? []}
          loading={loadingCounters}
          accentColor="#ef4444"
          onCardClick={id => navigate(`/card/${id}`)}
        />
        <CounterPanel
          title="Cartas que essa bate"
          cards={counters?.beats ?? []}
          loading={loadingCounters}
          accentColor="#22c55e"
          onCardClick={id => navigate(`/card/${id}`)}
        />
      </div>

      {/* Top decks */}
      {decks.length > 0 && (
        <div
          className="p-5 rounded-xl space-y-4"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          <h2 className="text-[14px] font-semibold" style={{ color: "var(--text-1)" }}>
            Decks que usam essa carta
          </h2>
          <div className="space-y-3">
            {decks.map(deck => (
              <div
                key={deck.deck_key}
                className="p-3 rounded-lg"
                style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
              >
                <div className="flex flex-wrap items-center gap-1 mb-2">
                  {deck.deck_cards.map(c => (
                    <div
                      key={c.id}
                      title={c.name}
                      style={{ opacity: c.id === id ? 1 : 0.65 }}
                    >
                      {c.icon_url
                        ? <img src={c.icon_url} alt={c.name} className="w-8 h-8 object-contain" />
                        : (
                          <div
                            className="w-8 h-8 rounded flex items-center justify-center text-[10px] font-semibold"
                            style={{ background: "var(--border)", color: "var(--text-3)" }}
                          >
                            {c.elixir}
                          </div>
                        )
                      }
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-4 text-[12px]" style={{ color: "var(--text-3)" }}>
                  <span style={{ color: wrColor(deck.win_rate), fontWeight: 600 }}>
                    {(deck.win_rate * 100).toFixed(1)}% WR
                  </span>
                  <span>{deck.games.toLocaleString("pt-BR")} partidas</span>
                  <span>{deck.avg_elixir.toFixed(1)} elixir médio</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CounterPanel({
  title,
  cards,
  loading,
  accentColor,
  onCardClick,
}: {
  title: string;
  cards: { id: string; name: string; icon_url: string; win_rate: number; encounters: number }[];
  loading: boolean;
  accentColor: string;
  onCardClick: (id: string) => void;
}) {
  return (
    <div
      className="p-5 rounded-xl space-y-3"
      style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
    >
      <h2 className="text-[14px] font-semibold" style={{ color: "var(--text-1)" }}>
        {title}
      </h2>
      {loading ? (
        <Skeleton className="h-40 rounded-xl w-full" />
      ) : cards.length === 0 ? (
        <p className="text-[13px]" style={{ color: "var(--text-3)" }}>Sem dados suficientes.</p>
      ) : (
        <div className="space-y-1.5">
          {cards.map(c => (
            <button
              key={c.id}
              onClick={() => onCardClick(c.id)}
              className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg transition-all text-left"
              style={{ background: "var(--surface-2)" }}
              onMouseEnter={e => (e.currentTarget.style.background = "var(--border)")}
              onMouseLeave={e => (e.currentTarget.style.background = "var(--surface-2)")}
            >
              {c.icon_url && (
                <img src={c.icon_url} alt={c.name} className="w-8 h-8 object-contain flex-shrink-0" />
              )}
              <span
                className="text-[13px] font-medium flex-1 truncate"
                style={{ color: "var(--text-1)" }}
              >
                {c.name}
              </span>
              <span
                className="text-[13px] font-semibold flex-shrink-0"
                style={{ color: accentColor }}
              >
                {(c.win_rate * 100).toFixed(1)}%
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
