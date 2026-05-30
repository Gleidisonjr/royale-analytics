import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords } from "lucide-react";
import { playerApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { RarityBadge } from "../components/ui/RarityBadge";
import { CardImage } from "../components/ui/CardImage";

function BattleCard({ battle }: { battle: any }) {
  const won = battle.result === "win";
  const trophyChange = battle.trophy_change;
  return (
    <div className={`border rounded-xl p-3 text-xs transition-colors ${won ? "border-green-900/50 bg-green-950/10" : "border-red-900/50 bg-red-950/10"}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`font-bold text-sm ${won ? "text-[#3fb950]" : "text-[#f85149]"}`}>
            {won ? "VITÓRIA" : "DERROTA"}
          </span>
          <span className={`font-mono font-bold text-sm ${won ? "text-[#3fb950]" : "text-[#f85149]"}`}>
            {battle.crowns} – {battle.opponent_crowns}
          </span>
        </div>
        <div className="flex items-center gap-3 text-slate-500">
          <span>{battle.arena}</span>
          <span className={`font-mono font-bold ${trophyChange >= 0 ? "text-green-400" : "text-red-400"}`}>
            {trophyChange >= 0 ? "+" : ""}{trophyChange} 🏆
          </span>
        </div>
      </div>

      {/* Decks */}
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-slate-500 mb-1.5 uppercase tracking-wider">Meu deck · {battle.my_elixir_avg.toFixed(1)}💧</p>
          <div className="flex flex-wrap gap-1">
            {battle.my_deck.map((c: any) => (
              <CardImage key={c.id} iconUrl={c.icon_url} name={c.name} elixir={c.elixir} size="sm" />
            ))}
          </div>
        </div>

        <div className="flex items-center self-center">
          <Swords size={14} className="text-slate-600" />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-slate-500 mb-1.5 uppercase tracking-wider text-right">Deck adversário</p>
          <div className="flex flex-wrap gap-1 justify-end">
            {battle.opp_deck?.map((c: any) => (
              <CardImage key={c.id} iconUrl={c.icon_url} name={c.name} elixir={c.elixir} size="sm" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlayerSearch() {
  const [tag, setTag]       = useState("");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["player", search],
    queryFn:  () => playerApi.get(search),
    enabled:  search.length > 3,
  });

  const handleSearch = () => {
    if (tag.trim()) setSearch(tag.trim().replace("#", ""));
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Search */}
      <div className="card">
        <h2 className="font-bold text-white mb-3">Buscar Jogador</h2>
        <div className="flex gap-2">
          <input
            value={tag}
            onChange={e => setTag(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
            placeholder="Tag do jogador (ex: #ABC123)"
            className="flex-1 bg-[#21262d] border border-[#30363d] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#f5a623]"
          />
          <button
            onClick={handleSearch}
            className="bg-[#f5a623] text-black px-4 py-2 rounded-lg font-semibold text-sm hover:bg-yellow-400 transition-colors flex items-center gap-2"
          >
            <Search size={14} /> Buscar
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="card h-32 flex items-center justify-center text-slate-500">Carregando perfil...</div>
      )}

      {error && (
        <div className="card border-red-900/60 text-red-400 text-sm">
          Jogador não encontrado. Verifique a tag e tente novamente.
        </div>
      )}

      {data && (
        <>
          {/* Perfil */}
          <div className="card">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-2xl font-bold text-white">{data.name}</h1>
                <p className="text-slate-400 text-sm">{data.tag} · Nível {data.level}</p>
                {data.clan && (
                  <p className="text-[#f5a623] text-sm mt-1">⚔️ {data.clan.name}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-[#f5a623]">{data.trophies.toLocaleString()} 🏆</p>
                <p className="text-slate-400 text-xs">Melhor: {data.best_trophies.toLocaleString()}</p>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Win Rate" value={`${(data.win_rate * 100).toFixed(1)}%`} accent="green" />
            <StatCard label="Vitórias" value={data.wins.toLocaleString()} accent="green" />
            <StatCard label="Derrotas" value={data.losses.toLocaleString()} accent="red" />
            <StatCard label="3-Coroas" value={data.three_crown_wins.toLocaleString()} accent="gold" />
          </div>

          {/* Ladder summary */}
          <div className="card">
            <h2 className="font-bold text-white mb-3">Ladder Recente ({data.ladder_summary.total} batalhas)</h2>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 bg-[#21262d] rounded-full h-3 overflow-hidden">
                <div
                  className="h-full bg-[#3fb950] rounded-full transition-all"
                  style={{ width: `${data.ladder_summary.win_rate * 100}%` }}
                />
              </div>
              <span className="text-sm font-bold text-[#3fb950]">
                {(data.ladder_summary.win_rate * 100).toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center text-sm">
              <div><p className="text-[#3fb950] font-bold text-xl">{data.ladder_summary.wins}</p><p className="text-slate-400">Vitórias</p></div>
              <div><p className="text-slate-200 font-bold text-xl">{data.ladder_summary.total}</p><p className="text-slate-400">Total</p></div>
              <div><p className="text-[#f85149] font-bold text-xl">{data.ladder_summary.losses}</p><p className="text-slate-400">Derrotas</p></div>
            </div>
          </div>

          {/* Cartas mais usadas */}
          <div className="card">
            <h2 className="font-bold text-white mb-3">Cartas Mais Usadas</h2>
            <div className="flex flex-wrap gap-3">
              {data.top_cards_used.map(card => (
                <div key={card.id} className="flex flex-col items-center gap-1.5 bg-[#21262d] rounded-xl p-3 w-20 border border-[#30363d]/60 hover:border-[#f5a623]/30 transition-colors">
                  <CardImage iconUrl={card.icon_url} name={card.name} size="md" showTooltip={false} />
                  <p className="text-[10px] text-slate-300 text-center leading-tight font-medium line-clamp-2">{card.name}</p>
                  <p className="text-[9px] text-slate-500">{card.uses}× usada</p>
                  {card.global_wr != null && (
                    <span className={`text-[9px] font-bold ${card.global_wr > 0.5 ? "text-green-400" : "text-red-400"}`}>
                      {(card.global_wr * 100).toFixed(1)}% WR
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Batalhas recentes */}
          <div className="card">
            <h2 className="font-bold text-white mb-3">Batalhas Recentes</h2>
            <div className="space-y-2">
              {data.recent_battles.slice(0, 10).map((b, i) => (
                <BattleCard key={i} battle={b} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
