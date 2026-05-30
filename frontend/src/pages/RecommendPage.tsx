import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Wand2, Search, Trophy, Zap, Star, ChevronRight, AlertCircle } from "lucide-react";
import axios from "axios";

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

const RARITY_COLOR: Record<string, string> = {
  Common:    "bg-slate-600 text-slate-200",
  Rare:      "bg-orange-800 text-orange-200",
  Epic:      "bg-purple-800 text-purple-200",
  Legendary: "bg-yellow-700 text-yellow-200",
  Champion:  "bg-red-800 text-red-200",
};

const LEVEL_COLOR = (level: number) => {
  if (level >= 14) return "text-yellow-400";
  if (level >= 11) return "text-green-400";
  if (level >= 8)  return "text-blue-400";
  return "text-slate-400";
};

function CardChip({ card }: { card: DeckCard }) {
  return (
    <div className="flex flex-col items-center gap-1 w-16">
      {card.icon_url ? (
        <img src={card.icon_url} alt={card.name} className="w-10 h-10 object-contain rounded" />
      ) : (
        <div className="w-10 h-10 rounded bg-white/10 flex items-center justify-center text-xs text-slate-400">
          {card.name.slice(0, 2)}
        </div>
      )}
      <span className="text-[9px] text-slate-400 text-center leading-tight line-clamp-2">{card.name}</span>
      <div className="flex items-center gap-0.5">
        <span className={`text-[10px] font-bold ${LEVEL_COLOR(card.user_level)}`}>Lv{card.user_level}</span>
        {card.elixir > 0 && (
          <span className="text-[9px] text-purple-400 ml-1">{card.elixir}💧</span>
        )}
      </div>
    </div>
  );
}

function DeckCard({ deck, rank }: { deck: DeckRecommendation; rank: number }) {
  const pct = (deck.win_rate * 100).toFixed(1);
  const isTop = rank <= 3;

  return (
    <div className={`rounded-xl border p-4 transition-all ${
      isTop
        ? "border-yellow-500/30 bg-yellow-500/5"
        : "border-white/[0.06] bg-white/[0.02]"
    }`}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`text-lg font-bold ${isTop ? "text-yellow-400" : "text-slate-500"}`}>
            #{rank}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-white font-semibold text-sm">{pct}% win rate</span>
              <span className="text-xs text-slate-500">{deck.games.toLocaleString()} jogos</span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Nível médio suas cartas: <span className={`font-medium ${LEVEL_COLOR(Math.round(deck.user_avg_level))}`}>{deck.user_avg_level}</span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500">Score</div>
          <div className="text-sm font-bold text-blue-400">{(deck.score * 100).toFixed(1)}</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 justify-start">
        {(deck.deck_cards || []).map((card) => (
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
      const { data } = await axios.get<RecommendResponse>(
        `/api/recommend/player/${encodeURIComponent(clean)}`
      );
      return data;
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tag.trim()) mutation.mutate(tag.trim());
  };

  const data = mutation.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Wand2 size={22} className="text-yellow-400" />
          Deck Recommender
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Informe sua tag e o sistema recomenda os melhores decks com base nas cartas e níveis que você tem.
        </p>
      </div>

      {/* Search */}
      <form onSubmit={handleSubmit} className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="#SUA TAG (ex: #ABC123)"
            className="w-full bg-white/[0.05] border border-white/10 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-500/50 focus:bg-white/[0.08] transition-all"
          />
        </div>
        <button
          type="submit"
          disabled={mutation.isPending || !tag.trim()}
          className="px-4 py-2.5 rounded-lg text-sm font-medium transition-all disabled:opacity-40"
          style={{ background: "linear-gradient(135deg, #f5a623, #ff8c00)", color: "#000" }}
        >
          {mutation.isPending ? "Buscando..." : "Recomendar"}
        </button>
      </form>

      {/* Error */}
      {mutation.isError && (
        <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-3">
          <AlertCircle size={14} />
          {mutation.error.message.includes("404")
            ? "Jogador não encontrado. Verifique a tag."
            : "Erro ao buscar dados. Tente novamente."}
        </div>
      )}

      {/* Results */}
      {data && (
        <div className="space-y-5">
          {/* Player summary */}
          <div className="flex flex-wrap gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Trophy size={14} className="text-yellow-400" />
              <span className="text-sm text-white font-medium">{data.player_name}</span>
              <span className="text-xs text-slate-500">{data.player_tag}</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-slate-400">
              <Zap size={12} className="text-yellow-500" />
              {data.player_trophies.toLocaleString()} troféus
            </div>
            <div className="flex items-center gap-1 text-xs text-slate-400">
              <Star size={12} className="text-blue-400" />
              {data.cards_owned} cartas
            </div>
            <div className="ml-auto text-xs text-slate-500">
              <span className="text-white font-medium">{data.total_eligible}</span> decks viáveis encontrados
            </div>
          </div>

          {/* No results */}
          {data.recommendations.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              <Wand2 size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhum deck meta encontrado com suas cartas atuais.</p>
              <p className="text-xs mt-1">Tente aumentar os níveis ou colecionar mais cartas.</p>
            </div>
          )}

          {/* Deck list */}
          <div className="space-y-3">
            {data.recommendations.map((deck, i) => (
              <DeckCard key={deck.deck_key} deck={deck} rank={i + 1} />
            ))}
          </div>

          {data.total_eligible > data.recommendations.length && (
            <p className="text-xs text-slate-600 text-center">
              Mostrando top {data.recommendations.length} de {data.total_eligible} decks viáveis
              <ChevronRight size={10} className="inline ml-1" />
            </p>
          )}
        </div>
      )}

      {/* Empty state */}
      {!data && !mutation.isPending && !mutation.isError && (
        <div className="text-center py-16 text-slate-600">
          <Wand2 size={40} className="mx-auto mb-4 opacity-20" />
          <p className="text-sm">Digite sua tag para ver os decks recomendados</p>
          <p className="text-xs mt-1">Baseado em {" "}
            <span className="text-slate-500">win rate real</span> e <span className="text-slate-500">seus níveis de carta</span>
          </p>
        </div>
      )}
    </div>
  );
}
