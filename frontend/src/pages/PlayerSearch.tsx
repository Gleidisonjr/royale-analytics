import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { playerApi } from "../lib/api";
import { StatCard } from "../components/ui/StatCard";
import { RarityBadge } from "../components/ui/RarityBadge";

function BattleCard({ battle }: { battle: any }) {
  const won = battle.result === "win";
  return (
    <div className={`border rounded-lg p-3 text-xs ${won ? "border-green-900/60 bg-green-950/20" : "border-red-900/60 bg-red-950/20"}`}>
      <div className="flex items-center justify-between mb-2">
        <span className={`font-bold ${won ? "text-[#3fb950]" : "text-[#f85149]"}`}>
          {won ? "VITÓRIA" : "DERROTA"} {battle.crowns}×{battle.opponent_crowns}
        </span>
        <span className="text-slate-500">{battle.arena}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {battle.my_deck.map((c: any) => (
          <div key={c.id} className="flex items-center gap-1" title={`${c.name} (${c.elixir} elixir)`}>
            {c.icon_url
              ? <img src={c.icon_url} alt={c.name} className="w-6 h-6 object-contain" />
              : <span className="bg-slate-700 px-1 rounded">{c.name.slice(0, 3)}</span>
            }
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-1 text-slate-500">
        <span>elixir médio: {battle.my_elixir_avg.toFixed(1)}</span>
        <span className={battle.trophy_change >= 0 ? "text-green-400" : "text-red-400"}>
          {battle.trophy_change >= 0 ? "+" : ""}{battle.trophy_change} 🏆
        </span>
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {data.top_cards_used.map(card => (
                <div key={card.id} className="bg-[#21262d] rounded-lg p-3 flex items-center gap-3">
                  {card.icon_url && <img src={card.icon_url} alt={card.name} className="w-10 h-10 object-contain" />}
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{card.name}</p>
                    <p className="text-xs text-slate-400">{card.uses}× usada</p>
                    {card.global_wr != null && (
                      <p className={`text-xs font-mono ${card.global_wr > 0.5 ? "text-green-400" : "text-red-400"}`}>
                        WR global: {(card.global_wr * 100).toFixed(1)}%
                      </p>
                    )}
                  </div>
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
