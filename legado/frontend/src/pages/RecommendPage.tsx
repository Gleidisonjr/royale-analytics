import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Wand2, Search, Trophy, Star, ChevronRight, AlertCircle } from "lucide-react";
import { CardImage } from "../components/ui/CardImage";
import { PageHeader } from "../components/ui/PageHeader";
import { WinRateCell } from "../components/ui/WinRateCell";
import { ElixirGem } from "../components/ui/ElixirGem";

interface DeckCard {
  id: string;
  name: string;
  elixir: number;
  rarity: string;
  icon_url: string;
  user_level: number;
}

interface DeckRecommendation {
  deck_key: string;
  deck_names: string[];
  win_rate: number;
  games: number;
  user_avg_level: number;
  score: number;
  avg_elixir?: number;
  deck_cards: DeckCard[];
}

interface RecommendResponse {
  player_tag: string;
  player_name: string;
  player_trophies: number;
  cards_owned: number;
  recommendations: DeckRecommendation[];
  total_eligible: number;
}

function levelStyle(level: number): { background: string; color: string; border: string } {
  if (level >= 14) return { background: "var(--gold-light)", color: "var(--gold)", border: "1px solid #fde68a" };
  if (level >= 11) return { background: "var(--blue-light)", color: "var(--purple)", border: "1px solid #bfdbfe" };
  return                { background: "var(--surface-2)",   color: "var(--text-3)", border: "1px solid var(--border)" };
}

function LevelPip({ level }: { level: number }) {
  return (
    <span
      className="inline-flex items-center justify-center text-[10px] font-bold rounded px-1.5 py-0.5 tabular-nums"
      style={levelStyle(level)}
    >
      Lv{level}
    </span>
  );
}

function CardChip({ card }: { card: DeckCard }) {
  return (
    <div className="flex flex-col items-center gap-1 w-14">
      <CardImage
        iconUrl={card.icon_url}
        name={card.name}
        elixir={card.elixir}
        userLevel={card.user_level}
        size="md"
        showTooltip={false}
      />
      <p className="text-[9px] text-center leading-tight line-clamp-2" style={{ color: "var(--text-2)" }}>
        {card.name}
      </p>
      <LevelPip level={card.user_level} />
    </div>
  );
}

function DeckRow({ deck, rank }: { deck: DeckRecommendation; rank: number }) {
  const isTop = rank <= 3;

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        background: isTop ? "var(--blue-light)" : "#fff",
        border: `1px solid ${isTop ? "#bfdbfe" : "var(--border)"}`,
      }}
    >
      <div
        className="flex items-center justify-between px-4 py-3 gap-3 flex-wrap"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-3">
          <span
            className="text-[20px] font-bold tabular-nums w-8 text-right flex-shrink-0"
            style={{ color: isTop ? "var(--purple)" : "var(--text-3)" }}
          >
            #{rank}
          </span>
          <div>
            <WinRateCell wr={deck.win_rate} showBar />
            <p className="text-[11px] mt-0.5" style={{ color: "var(--text-3)" }}>
              {deck.games.toLocaleString()} jogos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 ml-auto flex-shrink-0">
          {deck.avg_elixir !== undefined && (
            <div className="text-center">
              <ElixirGem cost={deck.avg_elixir.toFixed(1)} />
              <p className="text-[10px] mt-0.5" style={{ color: "var(--text-3)" }}>elixir</p>
            </div>
          )}
          <div className="text-center">
            <span
              className="text-[14px] font-bold tabular-nums"
              style={levelStyle(Math.round(deck.user_avg_level))}
            >
              {deck.user_avg_level.toFixed(1)}
            </span>
            <p className="text-[10px] mt-0.5" style={{ color: "var(--text-3)" }}>nível médio</p>
          </div>
          <div className="text-center">
            <span className="text-[13px] font-bold tabular-nums" style={{ color: "var(--purple)" }}>
              {(deck.score * 100).toFixed(1)}
            </span>
            <p className="text-[10px] mt-0.5" style={{ color: "var(--text-3)" }}>score</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 p-4">
        {(deck.deck_cards || []).map(card => (
          <CardChip key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}

export function RecommendPage() {
  const [tag, setTag] = useState("");

  const mutation = useMutation<RecommendResponse, Error, string>({
    mutationFn: async (playerTag: string) => {
      const clean = playerTag.replace(/^#/, "");
      const res = await fetch(`/api/recommend/player/${encodeURIComponent(clean)}`);
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json() as Promise<RecommendResponse>;
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tag.trim()) mutation.mutate(tag.trim());
  };

  const data = mutation.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Deck Recommender"
        description="Informe sua tag para receber os melhores decks baseados nas cartas e níveis que você tem."
      />

      {/* Search */}
      <form onSubmit={handleSubmit} className="card flex gap-2 items-center py-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
          <input
            value={tag}
            onChange={e => setTag(e.target.value)}
            placeholder="Tag do jogador — ex: #ABC123"
            className="input pl-9"
          />
        </div>
        <button
          type="submit"
          disabled={mutation.isPending || !tag.trim()}
          className="btn-primary flex items-center gap-1.5 flex-shrink-0 disabled:opacity-40"
        >
          <Wand2 size={13} />
          {mutation.isPending ? "Buscando..." : "Recomendar"}
        </button>
      </form>

      {mutation.isError && (
        <div
          className="card flex items-center gap-2 text-sm"
          style={{ borderColor: "#fecaca", color: "var(--wr-vlow)", background: "#fef2f2" }}
        >
          <AlertCircle size={14} />
          {mutation.error.message.includes("404")
            ? "Jogador não encontrado. Verifique a tag."
            : "Erro ao buscar dados. Tente novamente."}
        </div>
      )}

      {data && (
        <div className="space-y-4">
          {/* Player summary banner */}
          <div
            className="rounded-xl px-4 py-3 flex flex-wrap items-center gap-4"
            style={{ background: "#fff", border: "1px solid var(--border)" }}
          >
            <div className="flex items-center gap-2">
              <span className="font-bold text-[15px]" style={{ color: "var(--text-1)" }}>{data.player_name}</span>
              <span className="font-mono text-[12px]" style={{ color: "var(--text-3)" }}>{data.player_tag}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Trophy size={13} style={{ color: "var(--gold)" }} />
              <span className="text-[13px] font-bold tabular-nums" style={{ color: "var(--gold)" }}>
                {data.player_trophies.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Star size={13} style={{ color: "var(--purple)" }} />
              <span className="text-[13px]" style={{ color: "var(--text-2)" }}>{data.cards_owned} cartas</span>
            </div>
            <div className="ml-auto text-[12px]" style={{ color: "var(--text-3)" }}>
              <span className="font-bold" style={{ color: "var(--text-1)" }}>{data.total_eligible}</span> decks viáveis
            </div>
          </div>

          {data.recommendations.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 py-14" style={{ color: "var(--text-3)" }}>
              <Wand2 size={32} className="opacity-30" />
              <p className="text-sm font-medium">Nenhum deck meta encontrado com suas cartas atuais.</p>
              <p className="text-[12px]">Tente aumentar os níveis ou colecionar mais cartas.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recommendations.map((deck, i) => (
                <DeckRow key={deck.deck_key} deck={deck} rank={i + 1} />
              ))}
            </div>
          )}

          {data.total_eligible > data.recommendations.length && (
            <p className="text-[12px] text-center" style={{ color: "var(--text-3)" }}>
              Mostrando top {data.recommendations.length} de {data.total_eligible} decks viáveis
              <ChevronRight size={10} className="inline ml-1" />
            </p>
          )}
        </div>
      )}

      {!data && !mutation.isPending && !mutation.isError && (
        <div className="card flex flex-col items-center gap-3 py-16" style={{ color: "var(--text-3)" }}>
          <Wand2 size={40} className="opacity-20" />
          <p className="text-sm">Digite sua tag para ver os decks recomendados</p>
          <p className="text-[12px]">
            Baseado em <span style={{ color: "var(--text-2)" }}>win rate real</span> e{" "}
            <span style={{ color: "var(--text-2)" }}>seus níveis de carta</span>
          </p>
        </div>
      )}
    </div>
  );
}
