import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView } from "framer-motion";
import {
  BarChart2, Swords, ExternalLink, Database,
  TrendingUp, Users, Zap, Shield, Star, ArrowRight,
  Moon, Sun, ChevronDown, Trophy,
} from "lucide-react";
import { metaApi } from "../lib/api";
import { formatBattleCount } from "../lib/format";

function IconGithub({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function IconLinkedin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

/* Posições fixas para os cards no bg — evita reflow */
const CARD_POSITIONS = [
  { top: "8%",  left: "4%",  rotate: -8,  size: 90 },
  { top: "5%",  left: "18%", rotate:  4,  size: 80 },
  { top: "12%", left: "32%", rotate: -3,  size: 95 },
  { top: "6%",  left: "46%", rotate:  7,  size: 85 },
  { top: "10%", left: "60%", rotate: -5,  size: 90 },
  { top: "4%",  left: "74%", rotate:  3,  size: 80 },
  { top: "8%",  left: "87%", rotate: -6,  size: 88 },
  { top: "30%", left: "2%",  rotate:  5,  size: 85 },
  { top: "28%", left: "14%", rotate: -4,  size: 92 },
  { top: "33%", left: "27%", rotate:  6,  size: 78 },
  { top: "27%", left: "40%", rotate: -7,  size: 95 },
  { top: "31%", left: "53%", rotate:  4,  size: 82 },
  { top: "29%", left: "66%", rotate: -3,  size: 90 },
  { top: "32%", left: "79%", rotate:  8,  size: 85 },
  { top: "30%", left: "91%", rotate: -5,  size: 80 },
  { top: "54%", left: "6%",  rotate:  3,  size: 88 },
  { top: "58%", left: "20%", rotate: -6,  size: 82 },
  { top: "52%", left: "34%", rotate:  5,  size: 95 },
  { top: "56%", left: "48%", rotate: -4,  size: 78 },
  { top: "54%", left: "62%", rotate:  7,  size: 90 },
  { top: "57%", left: "75%", rotate: -3,  size: 85 },
  { top: "53%", left: "88%", rotate:  6,  size: 88 },
  { top: "76%", left: "3%",  rotate: -7,  size: 82 },
  { top: "78%", left: "16%", rotate:  4,  size: 92 },
  { top: "74%", left: "30%", rotate: -5,  size: 85 },
  { top: "77%", left: "44%", rotate:  3,  size: 78 },
  { top: "75%", left: "58%", rotate: -8,  size: 90 },
  { top: "79%", left: "72%", rotate:  5,  size: 85 },
  { top: "76%", left: "85%", rotate: -4,  size: 80 },
];

const ELIXIR_COLORS: Record<number, string> = {
  1: "#a855f7", 2: "#9333ea", 3: "#7c3aed",
  4: "#6d28d9", 5: "#5b21b6", 6: "#4c1d95",
  7: "#3b0764", 8: "#2e1065",
};

function FadeInSection({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 32 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, ease: "easeOut", delay }}
    >
      {children}
    </motion.div>
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const { data: cards } = useQuery({
    queryKey: ["cards-landing"],
    queryFn: () => metaApi.cards({ limit: 30, sort_by: "games_played" }),
    staleTime: 10 * 60 * 1000,
  });

  const { data: topCards } = useQuery({
    queryKey: ["cards-top5"],
    queryFn: () => metaApi.cards({ limit: 8, sort_by: "win_rate" }),
    staleTime: 10 * 60 * 1000,
  });

  const { data: summary } = useQuery({
    queryKey: ["summary"],
    queryFn: metaApi.summary,
    staleTime: 5 * 60 * 1000,
  });

  const battleCount = formatBattleCount(summary?.total_battles);

  return (
    <div style={{ fontFamily: "'Geist Variable', system-ui, sans-serif" }}>

      {/* ── NAV ─────────────────────────────────────────────────── */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 h-14"
        style={{
          background: "rgba(12, 26, 46, 0.75)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: "linear-gradient(135deg, #7c3aed, #6d28d9)" }}
          >
            <Swords size={13} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="font-bold text-[15px] text-white">
            Royale<span style={{ color: "#a78bfa" }}>Analytics</span>
          </span>
        </div>

        <div className="flex items-center gap-4">
          <a href="https://github.com/Gleidisonjr" target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[13px] font-medium transition-opacity hover:opacity-70"
            style={{ color: "rgba(255,255,255,0.7)", textDecoration: "none" }}>
            <IconGithub size={15} /> <span className="hidden sm:inline">GitHub</span>
          </a>
          <a href="https://www.linkedin.com/in/gleidisonjr/" target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[13px] font-medium transition-opacity hover:opacity-70"
            style={{ color: "rgba(255,255,255,0.7)", textDecoration: "none" }}>
            <IconLinkedin size={15} /> <span className="hidden sm:inline">LinkedIn</span>
          </a>
          <button onClick={() => setDark(d => !d)}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-opacity hover:opacity-70"
            style={{ background: "rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.8)" }}>
            {dark ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button onClick={() => navigate("/dashboard")}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "#7c3aed" }}>
            Abrir App <ArrowRight size={13} />
          </button>
        </div>
      </nav>

      {/* ── HERO (100vh) ─────────────────────────────────────────── */}
      <section
        className="relative flex flex-col items-center justify-center text-center overflow-hidden"
        style={{ minHeight: "100dvh", background: "#0a1628" }}
      >
        {/* Background: card grid */}
        <div className="absolute inset-0 overflow-hidden" style={{ opacity: 0.18 }}>
          {(cards ?? []).slice(0, CARD_POSITIONS.length).map((card, i) => {
            const pos = CARD_POSITIONS[i];
            return (
              <img
                key={card.card_id}
                src={card.icon_url}
                alt=""
                draggable={false}
                style={{
                  position: "absolute",
                  top: pos.top,
                  left: pos.left,
                  width: pos.size,
                  transform: `rotate(${pos.rotate}deg)`,
                  filter: "blur(0.5px) drop-shadow(0 4px 12px rgba(0,0,0,0.6))",
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              />
            );
          })}
        </div>

        {/* Gradient overlay — garante legibilidade */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 50% 50%, rgba(10,22,40,0.55) 0%, rgba(10,22,40,0.92) 70%, #0a1628 100%)",
          }}
        />

        {/* Hero content */}
        <div className="relative z-10 max-w-3xl mx-auto px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-semibold mb-6"
              style={{ background: "rgba(124,58,237,0.2)", color: "#a78bfa", border: "1px solid rgba(124,58,237,0.35)" }}
            >
              <span className="w-1.5 h-1.5 rounded-full inline-block animate-pulse" style={{ background: "#a78bfa" }} />
              {summary ? `${battleCount} batalhas analisadas ao vivo` : "Dados reais · Atualizado automaticamente"}
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="font-bold leading-tight mb-5"
            style={{ fontSize: "clamp(2.4rem, 6vw, 4rem)", color: "#ffffff" }}
          >
            Data Science aplicada ao{" "}
            <span style={{ color: "#a78bfa" }}>Clash Royale</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-[17px] mb-10 max-w-xl mx-auto"
            style={{ color: "rgba(255,255,255,0.65)", lineHeight: 1.7 }}
          >
            Quais cartas dominam o meta hoje? Qual a melhor resposta para o Hog Rider?
            Esse projeto responde com dados reais — não opiniões.
          </motion.p>

          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-wrap justify-center gap-6 mb-10"
          >
            {[
              { value: summary ? battleCount : "3.26M+", label: "Batalhas analisadas" },
              { value: summary ? String(summary.total_cards) : "168", label: "Cartas rastreadas" },
              { value: summary ? summary.avg_elixir_winner?.toFixed(2) : "3.74", label: "Elixir médio (vencedores)" },
              { value: "30 dias", label: "Janela de dados" },
            ].map(({ value, label }) => (
              <div key={label} className="text-center">
                <p className="text-3xl font-bold" style={{ color: "#ffffff" }}>{value}</p>
                <p className="text-[12px] mt-0.5" style={{ color: "rgba(255,255,255,0.45)" }}>{label}</p>
              </div>
            ))}
          </motion.div>

          {/* CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.4 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            <button
              onClick={() => navigate("/dashboard")}
              className="flex items-center gap-2 px-7 py-3.5 rounded-xl text-[15px] font-bold text-white transition-opacity hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #7c3aed, #6d28d9)" }}
            >
              Explorar o Dashboard
              <ArrowRight size={16} />
            </button>
            <a
              href="https://api-production-c53d.up.railway.app/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-7 py-3.5 rounded-xl text-[15px] font-semibold transition-colors"
              style={{
                background: "rgba(255,255,255,0.08)",
                color: "rgba(255,255,255,0.85)",
                border: "1px solid rgba(255,255,255,0.15)",
                textDecoration: "none",
              }}
            >
              <ExternalLink size={15} />
              API Docs
            </a>
          </motion.div>
        </div>

        {/* Scroll indicator */}
        <motion.div
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
          style={{ color: "rgba(255,255,255,0.3)" }}
          animate={{ y: [0, 6, 0] }}
          transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
        >
          <span className="text-[11px] tracking-wider uppercase">scroll</span>
          <ChevronDown size={16} />
        </motion.div>
      </section>

      {/* ── O QUE É CLASH ROYALE ─────────────────────────────────── */}
      <section style={{ background: "#0f1e35", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="max-w-5xl mx-auto px-6 py-20">
          <FadeInSection>
            <div className="flex items-center gap-2 mb-3">
              <Shield size={16} style={{ color: "#a78bfa" }} />
              <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: "#a78bfa" }}>
                Contexto do jogo
              </span>
            </div>
            <h2 className="text-3xl font-bold mb-10" style={{ color: "#fff" }}>
              O que é Clash Royale?
            </h2>
          </FadeInSection>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
            {/* Texto */}
            <FadeInSection delay={0.05}>
              <div className="space-y-4 text-[15px]" style={{ color: "rgba(255,255,255,0.65)", lineHeight: 1.8 }}>
                <p>
                  <strong style={{ color: "#fff" }}>Clash Royale</strong> é um jogo mobile de estratégia
                  em tempo real feito pela Supercell — a mesma empresa de Clash of Clans.
                  Com mais de <strong style={{ color: "#fff" }}>100 milhões de jogadores</strong>,
                  é um dos games mobile mais competitivos do mundo.
                </p>
                <p>
                  O jogo funciona assim: dois jogadores constroem um deck com{" "}
                  <strong style={{ color: "#fff" }}>8 cartas</strong> escolhidas entre as 168 disponíveis.
                  Cada carta representa uma tropa, feitiço ou estrutura. O objetivo é destruir
                  a torre do oponente antes que ele destrua a sua — em <strong style={{ color: "#fff" }}>3 minutos</strong>.
                </p>
                <p>
                  Cada carta custa <strong style={{ color: "#a78bfa" }}>elixir</strong> — um recurso que
                  regenera automaticamente. Gastar elixir na hora certa, escolher as cartas certas
                  e prever o deck do adversário é o que define um bom jogador.
                </p>
                <p>
                  Com 168 cartas e combinações quase infinitas de deck, analisar o "meta" —
                  as estratégias mais eficazes do momento — é um problema genuíno de
                  <strong style={{ color: "#fff" }}> Data Science</strong>. É exatamente isso que esse projeto faz.
                </p>
              </div>
            </FadeInSection>

            {/* Card showcase */}
            <FadeInSection delay={0.15}>
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-widest mb-4" style={{ color: "rgba(255,255,255,0.35)" }}>
                  Cartas com maior win rate agora
                </p>
                <div className="space-y-2">
                  {(topCards ?? []).slice(0, 6).map((card, i) => (
                    <div
                      key={card.card_id}
                      className="flex items-center gap-3 px-4 py-3 rounded-xl"
                      style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}
                    >
                      <span className="text-[12px] font-mono w-4 text-right" style={{ color: "rgba(255,255,255,0.25)" }}>
                        {i + 1}
                      </span>
                      <img src={card.icon_url} alt={card.card_name} width={38} height={38}
                        style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.5))" }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold truncate" style={{ color: "#fff" }}>
                            {card.card_name}
                          </span>
                          <span className="text-[13px] font-bold ml-3" style={{ color: "#4ade80" }}>
                            {(card.win_rate * 100).toFixed(1)}%
                          </span>
                        </div>
                        {/* Win rate bar */}
                        <div className="mt-1.5 h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${((card.win_rate - 0.45) / 0.15) * 100}%`,
                              background: "linear-gradient(90deg, #4ade80, #22c55e)",
                            }}
                          />
                        </div>
                      </div>
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0"
                        style={{ background: ELIXIR_COLORS[card.elixir] ?? "#7c3aed" }}
                      >
                        {card.elixir}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] mt-3" style={{ color: "rgba(255,255,255,0.25)" }}>
                  * Dados ao vivo — {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas no período` : "atualizando..."}
                </p>
              </div>
            </FadeInSection>
          </div>
        </div>
      </section>

      {/* ── FEATURES ─────────────────────────────────────────────── */}
      <section style={{ background: "#0a1628", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="max-w-5xl mx-auto px-6 py-20">
          <FadeInSection>
            <div className="text-center mb-12">
              <div className="flex items-center justify-center gap-2 mb-3">
                <Database size={16} style={{ color: "#a78bfa" }} />
                <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: "#a78bfa" }}>
                  Funcionalidades
                </span>
              </div>
              <h2 className="text-3xl font-bold" style={{ color: "#fff" }}>O que você encontra aqui</h2>
              <p className="text-[15px] mt-2" style={{ color: "rgba(255,255,255,0.45)" }}>
                14 páginas de análise, todas com dados reais
              </p>
            </div>
          </FadeInSection>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { icon: BarChart2, title: "Card Meta", desc: "Win rate e popularidade das 168 cartas com Wilson Confidence Interval — ranking estatisticamente robusto.", color: "#7c3aed" },
              { icon: Swords,    title: "Matchup Matrix", desc: "Confrontos diretos: carta A vence carta B em X% das vezes. Calculado sobre milhões de batalhas.", color: "#2563eb" },
              { icon: Star,      title: "Tier List", desc: "Classificação S/A/B/C/D por faixa de troféus. Atualiza com cada nova coleta de dados.", color: "#d97706" },
              { icon: TrendingUp, title: "Card Trending", desc: "Quais cartas subiram ou caíram no meta nas últimas 24h? Risers e fallers em tempo real.", color: "#059669" },
              { icon: Users,     title: "Perfil de Jogador", desc: "Busca qualquer jogador pelo #TAG: deck atual, coleção completa e arquétipo de jogo (Ciclo/Beatdown/Controle).", color: "#dc2626" },
              { icon: Zap,       title: "Deck Recommender", desc: "Dado o nível das suas cartas, qual deck você pode jogar no meta atual? IA de recomendação.", color: "#8b5cf6" },
              { icon: Trophy,    title: "Ranqueado (PoL)", desc: "Dados específicos do Path of Legends — análise do ladder competitivo de alto nível.", color: "#d97706" },
              { icon: Shield,    title: "Card Counters", desc: "Qual é a melhor resposta para cada carta? Counters calculados por win rate em confronto direto.", color: "#2563eb" },
              { icon: Database,  title: "15+ Hipóteses", desc: "Elixir vs vitória, arquétipos por faixa de troféus, vantagem de nível, diversidade do meta e mais.", color: "#059669" },
            ].map(({ icon: Icon, title, desc, color }, i) => (
              <FadeInSection key={title} delay={i * 0.04}>
                <div
                  className="p-5 rounded-xl h-full transition-colors"
                  style={{
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(255,255,255,0.07)",
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center mb-3"
                    style={{ background: `${color}22` }}
                  >
                    <Icon size={17} style={{ color }} />
                  </div>
                  <h3 className="font-semibold text-[14px] mb-1.5" style={{ color: "#fff" }}>{title}</h3>
                  <p className="text-[13px] leading-relaxed" style={{ color: "rgba(255,255,255,0.5)" }}>{desc}</p>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ── STACK TÉCNICA ────────────────────────────────────────── */}
      <section style={{ background: "#0f1e35", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="max-w-4xl mx-auto px-6 py-20">
          <FadeInSection>
            <div className="flex items-center gap-2 mb-3">
              <Zap size={16} style={{ color: "#a78bfa" }} />
              <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: "#a78bfa" }}>
                Por dentro do projeto
              </span>
            </div>
            <h2 className="text-3xl font-bold mb-2" style={{ color: "#fff" }}>
              Construído de ponta a ponta
            </h2>
            <p className="text-[15px] mb-10" style={{ color: "rgba(255,255,255,0.45)" }}>
              Backend, frontend, pipeline de dados e infraestrutura — por uma pessoa só.
            </p>
          </FadeInSection>

          {/* Architecture flow */}
          <FadeInSection delay={0.1}>
            <div
              className="p-6 rounded-2xl mb-8 font-mono text-[13px] leading-8"
              style={{ background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.6)" }}
            >
              <div className="flex flex-col gap-0">
                {[
                  { label: "Supercell API", detail: "→  dados oficiais de batalhas", color: "#f59e0b" },
                  { label: "Crawler BFS (Python)", detail: "→  busca em largura pelo grafo de jogadores", color: "#a78bfa" },
                  { label: "PostgreSQL (Railway)", detail: "→  3.26M+ batalhas indexadas", color: "#38bdf8" },
                  { label: "FastAPI + SQLAlchemy", detail: "→  30+ endpoints, analytics via SQL puro", color: "#34d399" },
                  { label: "React + TanStack Query", detail: "→  SPA com cache inteligente", color: "#fb923c" },
                  { label: "Vercel CDN", detail: "→  deploy automático via GitHub", color: "#a78bfa" },
                ].map(({ label, detail, color }, i, arr) => (
                  <div key={label} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-2 h-2 rounded-full mt-2.5 flex-shrink-0" style={{ background: color }} />
                      {i < arr.length - 1 && <div className="w-px flex-1 mt-0.5" style={{ background: "rgba(255,255,255,0.1)", minHeight: "16px" }} />}
                    </div>
                    <div>
                      <span style={{ color: "#fff", fontWeight: 600 }}>{label}</span>
                      <span style={{ color: "rgba(255,255,255,0.35)" }}> {detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </FadeInSection>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { title: "Wilson Confidence Interval", desc: "Ranking de cartas usa CI estatístico em vez de win rate bruto — mais robusto para amostras pequenas.", icon: "📊" },
              { title: "SQL puro em produção", desc: "Analytics via window functions e CTEs. Sem carregar dados em memória — suporta dataset ilimitado.", icon: "🗄️" },
              { title: "Cache inteligente no startup", desc: "FastAPI pré-computa queries pesadas na inicialização e atualiza a cada 2h — sem latência nas respostas.", icon: "⚡" },
              { title: "~$5/mês de infra", desc: "Railway Hobby + Vercel free tier. Sem Kubernetes, sem overhead — só o necessário para rodar bem.", icon: "💰" },
            ].map(({ title, desc, icon }, i) => (
              <FadeInSection key={title} delay={i * 0.06}>
                <div
                  className="flex gap-4 p-5 rounded-xl"
                  style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
                >
                  <span className="text-2xl flex-shrink-0">{icon}</span>
                  <div>
                    <h3 className="font-semibold text-[14px] mb-1" style={{ color: "#fff" }}>{title}</h3>
                    <p className="text-[13px] leading-relaxed" style={{ color: "rgba(255,255,255,0.5)" }}>{desc}</p>
                  </div>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* ── AUTOR ────────────────────────────────────────────────── */}
      <section style={{ background: "#0a1628" }}>
        <div className="max-w-3xl mx-auto px-6 py-20 text-center">
          <FadeInSection>
            <div
              className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-6 text-2xl font-bold"
              style={{ background: "linear-gradient(135deg, #7c3aed, #2563eb)", color: "#fff" }}
            >
              GJ
            </div>
            <h2 className="text-2xl font-bold mb-2" style={{ color: "#fff" }}>Gleidison Jr</h2>
            <p className="text-[15px] max-w-lg mx-auto mb-8" style={{ color: "rgba(255,255,255,0.55)", lineHeight: 1.75 }}>
              Desenvolvedor apaixonado por Data Science e engenharia de software.
              Royale Analytics foi construído do zero para demonstrar habilidades em
              pipeline de dados, APIs RESTful e visualização — com um problema real e divertido.
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <a
                href="https://www.linkedin.com/in/gleidisonjr/"
                target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: "#0a66c2", textDecoration: "none" }}
              >
                <IconLinkedin size={16} /> LinkedIn
              </a>
              <a
                href="https://github.com/Gleidisonjr"
                target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors"
                style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", color: "#fff", textDecoration: "none" }}
              >
                <IconGithub size={16} /> GitHub
              </a>
              <a
                href="https://github.com/Gleidisonjr/royale-analytics"
                target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors"
                style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", color: "#fff", textDecoration: "none" }}
              >
                <ExternalLink size={15} /> Ver código-fonte
              </a>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* ── CTA FINAL ────────────────────────────────────────────── */}
      <section style={{ background: "linear-gradient(135deg, #4c1d95 0%, #1e3a8a 100%)" }}>
        <div className="max-w-2xl mx-auto px-6 py-16 text-center">
          <FadeInSection>
            <h2 className="text-2xl font-bold mb-2 text-white">Quer explorar os dados?</h2>
            <p className="text-[15px] mb-8" style={{ color: "rgba(255,255,255,0.7)" }}>
              {summary ? `${battleCount} batalhas reais.` : "3.26M+ batalhas reais."} Sem conta. Sem cadastro.
            </p>
            <button
              onClick={() => navigate("/dashboard")}
              className="flex items-center gap-2 mx-auto px-8 py-3.5 rounded-xl text-[15px] font-bold transition-opacity hover:opacity-90"
              style={{ background: "#fff", color: "#4c1d95" }}
            >
              Abrir o Dashboard <ArrowRight size={16} />
            </button>
          </FadeInSection>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────── */}
      <footer
        className="px-6 py-4 text-center text-[12px]"
        style={{ background: "#070f1c", color: "rgba(255,255,255,0.25)" }}
      >
        Royale Analytics · Dados via API oficial Supercell · Not affiliated with Supercell ·{" "}
        <a href="https://github.com/Gleidisonjr/royale-analytics" target="_blank" rel="noopener noreferrer"
          style={{ color: "rgba(255,255,255,0.35)", textDecoration: "none" }}>
          Ver código no GitHub
        </a>
      </footer>
    </div>
  );
}
