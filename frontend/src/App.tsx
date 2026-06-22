import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import {
  BarChart2, Layers, User, Grid2x2, TrendingUp, Zap,
  GitCompareArrows, Wand2, Swords, Menu, X, Radio, Compass,
  BookOpen, MessageSquare, ChevronLeft, Trophy, Star, Moon, Sun, Archive,
  Home,
} from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { metaApi } from "./lib/api";
import { formatBattleCount } from "./lib/format";
import { LandingPage } from "./pages/LandingPage";
import { MetaDashboard } from "./pages/MetaDashboard";
import { DecksPage }     from "./pages/DecksPage";
import { PlayerSearch }  from "./pages/PlayerSearch";
import { MatchupPage }   from "./pages/MatchupPage";
import { EstatisticasPage } from "./pages/EstatisticasPage";
import { ComparePage }   from "./pages/ComparePage";
import { RecommendPage } from "./pages/RecommendPage";
import { LiveMetaPage }  from "./pages/LiveMetaPage";
import { PolPage }      from "./pages/PolPage";
import { CardLevelsPage } from "./pages/CardLevelsPage";
import { TierListPage }      from "./pages/TierListPage";
import { CardCountersPage }  from "./pages/CardCountersPage";
import { CardDetailPage }    from "./pages/CardDetailPage";
import { GlobalSearch }      from "./components/GlobalSearch";
import { ArchivePage }       from "./pages/ArchivePage";
import { ExplorePage }       from "./pages/ExplorePage";

const NAV: { path: string; label: string; icon: React.ElementType; description: string }[] = [
  { path: "/dashboard",  label: "Card Meta",    icon: BarChart2,        description: "Win rates & usage" },
  { path: "/decks",     label: "Decks",        icon: Layers,           description: "Top decks & sinergias" },
  { path: "/matchup",   label: "Matchup",      icon: Grid2x2,          description: "Carta vs carta" },
  { path: "/stats",     label: "Estatísticas", icon: TrendingUp,  description: "Gráficos, trends e hipóteses" },
  { path: "/levels",    label: "Card Levels",  icon: Zap,              description: "Níveis & coleção" },
  { path: "/compare",   label: "Compare",      icon: GitCompareArrows, description: "Jogador vs jogador" },
  { path: "/player",    label: "Player",       icon: User,             description: "Perfil & batalhas" },
  { path: "/recommend", label: "Recommender",  icon: Wand2,            description: "Deck por nível" },
  { path: "/live",      label: "Live Meta",    icon: Radio,            description: "Snapshots ao vivo" },
  { path: "/pol",       label: "Ranqueado",    icon: Trophy,           description: "Ranking competitivo" },
  { path: "/tier",      label: "Tier List",    icon: Star,             description: "S/A/B/C/D por win rate" },
  { path: "/counters",  label: "Counters",     icon: Swords,           description: "Counters por carta" },
  { path: "/archive",  label: "Archive",      icon: Archive,          description: "Batalhas históricas" },
  { path: "/explore",  label: "Explorar",     icon: Compass,          description: "Trends & hipóteses" },
];

const PAGE_VARIANTS = {
  initial:  { opacity: 0, y: 6 },
  animate:  { opacity: 1, y: 0, transition: { duration: 0.2, ease: "easeOut" as const } },
  exit:     { opacity: 0, y: -4, transition: { duration: 0.12 } },
};

export default function App() {
  const [sidebarOpen, setSidebar] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark]           = useState(() => localStorage.getItem("theme") === "dark");

  const navTo    = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const { data: summary } = useQuery({
    queryKey: ["summary"],
    queryFn:   metaApi.summary,
    staleTime: 5 * 60 * 1000,
  });
  const battleCount = formatBattleCount(summary?.total_battles);

  if (location.pathname === "/") return <LandingPage />;

  function navigate(path: string) {
    navTo(path);
    setSidebar(false);
  }

  return (
    <TooltipProvider>
      <div className="min-h-screen flex flex-col" style={{ background: "var(--surface-2)" }}>

        {/* Top Bar */}
        <header
          className="sticky top-0 z-50 flex items-center h-14 px-4 gap-4"
          style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}
        >
          {/* Mobile hamburger */}
          <button
            className="lg:hidden p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--text-2)" }}
            onClick={() => setSidebar(s => !s)}
          >
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          {/* Logo */}
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2.5 flex-shrink-0 group"
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shadow-sm"
              style={{ background: "linear-gradient(135deg, var(--purple), var(--purple-hi))" }}
            >
              <Swords size={15} className="text-white" strokeWidth={2.5} />
            </div>
            <span className="font-bold text-[15px] hidden sm:block" style={{ color: "var(--text-1)" }}>
              Royale<span style={{ color: "var(--purple)" }}>Analytics</span>
            </span>
          </button>

          <div className="flex-1 flex items-center justify-center">
            <GlobalSearch />
          </div>

          {/* Dark mode toggle */}
          <button
            onClick={() => setDark(d => !d)}
            className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-2)" }}
            title={dark ? "Modo claro" : "Modo escuro"}
          >
            {dark ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          {summary && (
            <div
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium"
              style={{ background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
            >
              <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: "var(--green)" }} />
              {battleCount} batalhas
              {summary.period_end && (
                <>
                  <span style={{ opacity: 0.4 }}>{"·"}</span>
                  <span>
                    {new Date(summary.period_end).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </span>
                </>
              )}
            </div>
          )}
        </header>

        {/* Banner: coleta em andamento */}
        {summary && summary.total_battles < 1000 && (
          <div
            className="flex items-center gap-3 px-5 py-2 text-[12px] font-medium"
            style={{ background: "#fffbeb", borderBottom: "1px solid #fde68a", color: "#92400e" }}
          >
            <span className="w-2 h-2 rounded-full flex-shrink-0 animate-pulse" style={{ background: "#f59e0b" }} />
            <span>
              Coletando dados &mdash; <strong>{summary.total_battles.toLocaleString("pt-BR")} batalhas</strong> registradas.
              Analytics completo disponível a partir de ~1.000 batalhas.
            </span>
          </div>
        )}

        <div className="flex flex-1 overflow-hidden">

          {/* Mobile overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 z-40 lg:hidden"
              style={{ background: "rgba(15,20,25,0.3)", backdropFilter: "blur(2px)" }}
              onClick={() => setSidebar(false)}
            />
          )}

          {/* Sidebar */}
          <aside
            className={`
              fixed lg:static top-14 left-0 z-40 h-[calc(100vh-56px)] flex flex-col
              transition-all duration-250 ease-out overflow-hidden
              ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
            `}
            style={{
              width: collapsed ? 64 : 220,
              background: "var(--surface)",
              borderRight: "1px solid var(--border)",
            }}
          >
            <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
              {!collapsed && (
                <p className="text-[10px] uppercase tracking-widest font-semibold px-3 py-2"
                   style={{ color: "var(--text-3)" }}>
                  Análises
                </p>
              )}

              {NAV.map(({ path, label, icon: Icon, description }) => {
                const active = location.pathname === path;
                return (
                  <button
                    key={path}
                    onClick={() => navigate(path)}
                    title={collapsed ? label : undefined}
                    className={`
                      w-full flex items-center gap-3 rounded-lg transition-all
                      ${collapsed ? "justify-center px-2 py-2.5" : "px-3 py-2.5"}
                    `}
                    style={active ? {
                      background: "var(--purple-light)",
                      color: "var(--purple)",
                      borderLeft: collapsed ? "none" : "2px solid var(--purple)",
                      paddingLeft: collapsed ? undefined : "10px",
                    } : {
                      color: "var(--text-2)",
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.background = "var(--surface-2)"; }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
                  >
                    <Icon size={17} strokeWidth={active ? 2.5 : 2} style={{ flexShrink: 0 }} />
                    {!collapsed && (
                      <div className="text-left min-w-0">
                        <p className="text-[13px] font-medium leading-tight truncate">{label}</p>
                        <p className="text-[11px] leading-tight mt-0.5 truncate" style={{ color: active ? "var(--purple)" : "var(--text-3)", opacity: 0.85 }}>
                          {description}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}

              <div className="my-3" style={{ borderTop: "1px solid var(--border)" }} />

              {!collapsed && (
                <p className="text-[10px] uppercase tracking-widest font-semibold px-3 py-2"
                   style={{ color: "var(--text-3)" }}>
                  Recursos
                </p>
              )}

              <button
                onClick={() => navigate("/")}
                title={collapsed ? "Sobre o Projeto" : undefined}
                className={`w-full flex items-center gap-3 rounded-lg transition-all py-2.5 ${collapsed ? "justify-center px-2" : "px-3"}`}
                style={{ color: "var(--text-3)", background: "transparent" }}
                onMouseEnter={e => { e.currentTarget.style.background = "var(--surface-2)"; e.currentTarget.style.color = "var(--text-2)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-3)"; }}
              >
                <Home size={16} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                {!collapsed && <span className="text-[13px]">Sobre o Projeto</span>}
              </button>

              {[
                { icon: BookOpen,      label: "API Docs",  href: "https://api-production-c53d.up.railway.app/docs" },
                { icon: MessageSquare, label: "Feedback",  href: "https://github.com/Gleidisonjr/royale-analytics/issues" },
              ].map(({ icon: Icon, label, href }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={collapsed ? label : undefined}
                  className={`w-full flex items-center gap-3 rounded-lg transition-all py-2.5 ${collapsed ? "justify-center px-2" : "px-3"}`}
                  style={{ color: "var(--text-3)", textDecoration: "none" }}
                  onMouseEnter={e => { e.currentTarget.style.background = "var(--surface-2)"; e.currentTarget.style.color = "var(--text-2)"; }}
                  onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-3)"; }}
                >
                  <Icon size={16} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                  {!collapsed && <span className="text-[13px]">{label}</span>}
                </a>
              ))}
            </nav>

            <div className="hidden lg:block p-3" style={{ borderTop: "1px solid var(--border)" }}>
              <button
                onClick={() => setCollapsed(c => !c)}
                className={`w-full flex items-center gap-2 rounded-lg py-2 px-3 transition-all text-[12px] font-medium ${collapsed ? "justify-center" : ""}`}
                style={{ color: "var(--text-3)" }}
                onMouseEnter={e => { e.currentTarget.style.background = "var(--surface-2)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
              >
                <ChevronLeft size={14} style={{ transform: collapsed ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }} />
                {!collapsed && <span>Recolher</span>}
              </button>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 overflow-y-auto min-w-0">
            <div className="max-w-6xl mx-auto px-5 py-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={location.pathname}
                  variants={PAGE_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  <Routes>
                    <Route path="/dashboard"  element={<MetaDashboard />} />
                    <Route path="/decks"     element={<DecksPage />} />
                    <Route path="/matchup"   element={<MatchupPage />} />
                    <Route path="/stats"     element={<EstatisticasPage />} />
                    <Route path="/levels"    element={<CardLevelsPage />} />
                    <Route path="/compare"   element={<ComparePage />} />
                    <Route path="/player"    element={<PlayerSearch />} />
                    <Route path="/recommend" element={<RecommendPage />} />
                    <Route path="/live"      element={<LiveMetaPage />} />
                    <Route path="/pol"       element={<PolPage />} />
                    <Route path="/tier"      element={<TierListPage />} />
                    <Route path="/counters"  element={<CardCountersPage />} />
                    <Route path="/card/:id"  element={<CardDetailPage />} />
                    <Route path="/archive"  element={<ArchivePage />} />
                    <Route path="/explore"  element={<ExplorePage />} />
                    <Route path="*"          element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer */}
            <footer className="px-5 py-4 mt-8" style={{ borderTop: "1px solid var(--border)" }}>
              <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]" style={{ color: "var(--text-3)" }}>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded flex items-center justify-center" style={{ background: "linear-gradient(135deg, var(--purple), var(--purple-hi))" }}>
                    <Swords size={10} className="text-white" />
                  </div>
                  <span className="font-semibold" style={{ color: "var(--text-2)" }}>Royale Analytics</span>
                  <span>{"·"}</span>
                  <span>Dados reais via API oficial Supercell {"·"} Atualizado a cada 6h</span>
                </div>
                <span>Not affiliated with Supercell</span>
              </div>
            </footer>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
