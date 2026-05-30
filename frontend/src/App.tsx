import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart2, Layers, User, Grid2x2, TrendingUp, Activity, GitCompareArrows, Wand2 } from "lucide-react";
import { metaApi } from "./lib/api";
import { formatBattleCount } from "./lib/format";
import { MetaDashboard } from "./pages/MetaDashboard";
import { DecksPage }     from "./pages/DecksPage";
import { PlayerSearch }  from "./pages/PlayerSearch";
import { MatchupPage }   from "./pages/MatchupPage";
import { StatsPage }     from "./pages/StatsPage";
import { ComparePage }    from "./pages/ComparePage";
import { RecommendPage } from "./pages/RecommendPage";

type Page = "meta" | "decks" | "matchup" | "stats" | "compare" | "player" | "recommend";

const NAV: { id: Page; label: string; icon: React.ElementType }[] = [
  { id: "meta",    label: "Meta",    icon: BarChart2  },
  { id: "decks",   label: "Decks",   icon: Layers     },
  { id: "matchup", label: "Matchup", icon: Grid2x2    },
  { id: "stats",   label: "Stats",   icon: TrendingUp },
  { id: "compare", label: "Comparar", icon: GitCompareArrows },
  { id: "player",    label: "Jogador",    icon: User       },
  { id: "recommend", label: "Recomendar", icon: Wand2      },
];

export default function App() {
  const [page, setPage] = useState<Page>("meta");
  const [animKey, setAnimKey] = useState(0);
  const { data: summary } = useQuery({
    queryKey: ["summary"],
    queryFn: metaApi.summary,
    staleTime: 5 * 60 * 1000,
  });
  const battleLabel = formatBattleCount(summary?.total_battles);

  function navigate(id: Page) {
    if (id === page) return;
    setPage(id);
    setAnimKey(k => k + 1);
  }

  return (
    <div className="min-h-screen bg-[#0d1117]">

      {/* ── Navbar ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 glass border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">

          {/* Logo */}
          <div className="flex items-center gap-3">
            {/* Gradient logo mark */}
            <div className="relative w-8 h-8 flex items-center justify-center flex-shrink-0">
              <div
                className="absolute inset-0 rounded-lg"
                style={{
                  background: "linear-gradient(135deg, #f5a623 0%, #ff8c00 50%, #f5a623 100%)",
                  boxShadow: "0 0 16px rgba(245,166,35,0.4)",
                }}
              />
              <BarChart2 size={15} className="text-black relative z-10" strokeWidth={2.5} />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-bold text-white text-[13px] tracking-wide gradient-text">
                Royale Analytics
              </span>
              <span className="text-[10px] text-slate-500 hidden sm:block">{battleLabel} batalhas · Dados reais</span>
            </div>
          </div>

          {/* Nav items */}
          <nav className="flex gap-0.5">
            {NAV.map(({ id, label, icon: Icon }) => {
              const active = page === id;
              return (
                <button
                  key={id}
                  onClick={() => navigate(id)}
                  className={`nav-pill ${
                    active
                      ? "text-black bg-[#f5a623] shadow-[0_0_12px_rgba(245,166,35,0.35)]"
                      : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]"
                  }`}
                >
                  <Icon size={14} strokeWidth={active ? 2.5 : 2} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div key={animKey} className="page-fade">
          {page === "meta"    && <MetaDashboard />}
          {page === "decks"   && <DecksPage />}
          {page === "matchup" && <MatchupPage />}
          {page === "stats"   && <StatsPage />}
          {page === "compare" && <ComparePage />}
          {page === "player"    && <PlayerSearch />}
          {page === "recommend" && <RecommendPage />}
        </div>
      </main>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer className="border-t border-[#30363d]/60 mt-16 py-8">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div
                className="w-5 h-5 rounded flex items-center justify-center"
                style={{ background: "linear-gradient(135deg, #f5a623, #ff8c00)" }}
              >
                <Activity size={10} className="text-black" />
              </div>
              <span className="text-xs text-slate-500 font-medium">Royale Analytics</span>
            </div>

            <div className="flex items-center gap-6 text-[11px] text-slate-600">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                {battleLabel} batalhas analisadas
              </span>
              <span>Atualizado a cada 6h</span>
              <span>API oficial Supercell</span>
              <span className="text-slate-700">Not affiliated with Supercell</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
