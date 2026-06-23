import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView, animate } from "framer-motion";
import {
  Swords, ExternalLink, Database, TrendingUp, Users,
  Zap, Shield, Star, ArrowRight, Moon, Sun, ChevronDown,
  Trophy, BarChart2, GitMerge, CircleDollarSign,
} from "lucide-react";
import { metaApi } from "../lib/api";
import type { CardStat } from "../lib/api";

/* ─── SVG logos ─────────────────────────────────────────────── */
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

/* ─── Partículas (canvas) ────────────────────────────────────── */
function ParticlesCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener("resize", resize);
    type P = { x: number; y: number; r: number; o: number; vx: number; vy: number };
    const pts: P[] = Array.from({ length: 70 }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: Math.random() * 1.3 + 0.3, o: Math.random() * 0.3 + 0.05,
      vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
    }));
    let id: number;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pts.forEach(p => {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(167,139,250,${p.o})`; ctx.fill();
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
      });
      id = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.55 }} />;
}

/* ─── Marquee ────────────────────────────────────────────────── */
function Marquee({ cards, reverse = false }: { cards: CardStat[]; reverse?: boolean }) {
  const items = [...cards, ...cards, ...cards];
  const dir = reverse ? "marquee-right" : "marquee-left";
  return (
    <div style={{ overflow: "hidden", WebkitMaskImage: "linear-gradient(to right, transparent, black 8%, black 92%, transparent)" }}>
      <div style={{ display: "flex", gap: 8, width: "max-content", animation: `${dir} 40s linear infinite` }}>
        {items.map((c, i) => (
          <div key={i} style={{
            width: 54, height: 66, borderRadius: 10, flexShrink: 0,
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.09)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <img src={c.icon_url} alt="" width={42} height={42}
              style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.6))" }} draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Contador animado ───────────────────────────────────────── */
function NumberTicker({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  useEffect(() => {
    if (!inView) return;
    const ctrl = animate(0, to, {
      duration: 2.2, ease: [0, 0, 0.2, 1],
      onUpdate(v) {
        if (ref.current) ref.current.textContent = v.toFixed(decimals).replace(".", ",") + suffix;
      },
    });
    return () => ctrl.stop();
  }, [inView, to, suffix, decimals]);
  return <span ref={ref}>0{suffix}</span>;
}

/* ─── Spotlight card ─────────────────────────────────────────── */
function SpotlightCard({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  const [pos, setPos] = useState({ x: 0, y: 0, on: false });
  return (
    <div
      style={{ position: "relative", ...style }}
      onMouseMove={e => {
        const r = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - r.left, y: e.clientY - r.top, on: true });
      }}
      onMouseLeave={() => setPos(p => ({ ...p, on: false }))}
    >
      <div style={{
        position: "absolute", inset: 0, borderRadius: "inherit", pointerEvents: "none", zIndex: 0,
        background: pos.on ? `radial-gradient(360px circle at ${pos.x}px ${pos.y}px, rgba(124,58,237,0.14), transparent 70%)` : "none",
        transition: "background 0.1s",
      }} />
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
    </div>
  );
}

/* ─── Fade-in on scroll ──────────────────────────────────────── */
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, ease: "easeOut", delay }}>
      {children}
    </motion.div>
  );
}

const ELIXIR_COLOR: Record<number, string> = {
  1: "#a855f7", 2: "#9333ea", 3: "#7c3aed",
  4: "#6d28d9", 5: "#5b21b6", 6: "#4c1d95", 7: "#3b0764", 8: "#2e1065",
};

/* ─── LandingPage ────────────────────────────────────────────── */
export function LandingPage() {
  const nav = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary, staleTime: 5 * 60 * 1000 });
  const { data: allCards } = useQuery({ queryKey: ["cards-marquee"], queryFn: () => metaApi.cards({ limit: 50, sort_by: "games_played" }), staleTime: 10 * 60 * 1000 });
  const { data: topCards } = useQuery({ queryKey: ["cards-top"], queryFn: () => metaApi.cards({ limit: 8, sort_by: "win_rate" }), staleTime: 10 * 60 * 1000 });

  const row1 = allCards?.slice(0, 25) ?? [];
  const row2 = allCards?.slice(25, 50) ?? [];
  const total = summary?.total_battles ?? 3261000;

  return (
    <>
      {/* Keyframes */}
      <style>{`
        @keyframes marquee-left  { from { transform: translateX(0) } to { transform: translateX(-33.333%) } }
        @keyframes marquee-right { from { transform: translateX(-33.333%) } to { transform: translateX(0) } }
        @keyframes beam { 0%,100% { opacity:.6 } 50% { opacity:1 } }
      `}</style>

      <div style={{ fontFamily: "'Geist Variable', system-ui, sans-serif", color: "#fff" }}>

        {/* ── NAV ── */}
        <nav style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 24px", height: 56,
          background: "rgba(8,14,26,0.7)", backdropFilter: "blur(14px)",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={13} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 700, fontSize: 15 }}>
              Royale<span style={{ color: "#a78bfa" }}>Analytics</span>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {[
              { href: "https://github.com/Gleidisonjr", icon: <IconGithub size={15} />, label: "GitHub" },
              { href: "https://www.linkedin.com/in/gleidisonjr/", icon: <IconLinkedin size={15} />, label: "LinkedIn" },
            ].map(({ href, icon, label }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.6)", textDecoration: "none" }}>
                {icon} <span>{label}</span>
              </a>
            ))}
            <button onClick={() => setDark(d => !d)} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.7)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {dark ? <Sun size={13} /> : <Moon size={13} />}
            </button>
            <button onClick={() => nav("/dashboard")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 16px", borderRadius: 8, background: "#7c3aed", color: "#fff", fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer" }}>
              Abrir App <ArrowRight size={13} />
            </button>
          </div>
        </nav>

        {/* ── HERO ── */}
        <section style={{ minHeight: "100dvh", background: "#080e1a", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
          <ParticlesCanvas />

          {/* Glow central */}
          <div style={{ position: "absolute", top: "30%", left: "50%", transform: "translate(-50%,-50%)", width: 600, height: 400, background: "radial-gradient(ellipse, rgba(124,58,237,0.18) 0%, transparent 70%)", pointerEvents: "none" }} />

          <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 720, padding: "0 24px", textAlign: "center" }}>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px", borderRadius: 999, background: "rgba(124,58,237,0.18)", border: "1px solid rgba(124,58,237,0.35)", fontSize: 12, fontWeight: 600, color: "#a78bfa", marginBottom: 24 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#a78bfa", display: "inline-block", animation: "beam 2s ease-in-out infinite" }} />
                Dados reais · Atualizado automaticamente
              </div>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}
              style={{ fontSize: "clamp(2.2rem,5.5vw,3.8rem)", fontWeight: 800, lineHeight: 1.12, margin: "0 0 18px", letterSpacing: "-0.02em" }}>
              Data Science aplicada ao{" "}
              <span style={{ background: "linear-gradient(135deg, #a78bfa, #7c3aed, #6d28d9)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                Clash Royale
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.16 }}
              style={{ fontSize: 17, color: "rgba(255,255,255,0.55)", lineHeight: 1.7, marginBottom: 36, maxWidth: 560, marginLeft: "auto", marginRight: "auto" }}>
              Quais cartas dominam o meta hoje? Qual a melhor resposta para o Hog Rider?
              Esse projeto responde com dados reais — não opiniões.
            </motion.p>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.24 }}
              style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "24px 40px", marginBottom: 36 }}>
              {[
                { label: "Batalhas analisadas", value: total, suffix: "", display: "ticker-big" },
                { label: "Cartas rastreadas",   value: summary?.total_cards ?? 168, suffix: "", display: "ticker" },
                { label: "Elixir médio (vitória)", value: summary?.avg_elixir_winner ?? 3.74, suffix: "", display: "decimal" },
                { label: "Janela de dados",     value: 30, suffix: " dias", display: "ticker" },
              ].map(({ label, value, suffix, display }) => (
                <div key={label} style={{ textAlign: "center" }}>
                  <p style={{ fontSize: "clamp(1.6rem,3vw,2.4rem)", fontWeight: 800, margin: 0, color: "#fff", letterSpacing: "-0.02em" }}>
                    {display === "ticker-big"
                      ? <><NumberTicker to={value / 1_000_000} suffix="M" decimals={2} /></>
                      : display === "decimal"
                      ? <NumberTicker to={value as number} suffix="" decimals={2} />
                      : <NumberTicker to={value as number} suffix={suffix} />}
                  </p>
                  <p style={{ fontSize: 12, color: "rgba(255,255,255,0.38)", marginTop: 4 }}>{label}</p>
                </div>
              ))}
            </motion.div>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.32 }}
              style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
              <button onClick={() => nav("/dashboard")} style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 28px", borderRadius: 12, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", fontSize: 15, fontWeight: 700, border: "none", cursor: "pointer" }}>
                Explorar o Dashboard <ArrowRight size={16} />
              </button>
              <a href="https://api-production-c53d.up.railway.app/docs" target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 28px", borderRadius: 12, background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.85)", fontSize: 15, fontWeight: 600, border: "1px solid rgba(255,255,255,0.12)", textDecoration: "none" }}>
                <ExternalLink size={15} /> API Docs
              </a>
            </motion.div>
          </div>

          {/* Scroll cue */}
          <motion.div
            style={{ position: "absolute", bottom: 28, left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, color: "rgba(255,255,255,0.25)" }}
            animate={{ y: [0, 7, 0] }} transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}>
            <span style={{ fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase" }}>scroll</span>
            <ChevronDown size={15} />
          </motion.div>
        </section>

        {/* ── MARQUEE STRIP ── */}
        {allCards && allCards.length > 0 && (
          <section style={{ background: "#0d1525", padding: "28px 0", borderTop: "1px solid rgba(255,255,255,0.05)", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Marquee cards={row1} />
              <Marquee cards={row2.length > 0 ? row2 : row1} reverse />
            </div>
            <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.2)", marginTop: 14, letterSpacing: "0.1em", textTransform: "uppercase" }}>
              {summary?.total_cards ?? 168} cartas rastreadas em tempo real
            </p>
          </section>
        )}

        {/* ── O QUE É CLASH ROYALE ── */}
        <section style={{ background: "#0a1220", borderBottom: "1px solid rgba(255,255,255,0.05)", padding: "80px 24px" }}>
          <div style={{ maxWidth: 1000, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <Shield size={15} style={{ color: "#a78bfa" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#a78bfa" }}>Contexto do jogo</span>
              </div>
              <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.4rem)", fontWeight: 800, marginBottom: 40, letterSpacing: "-0.02em" }}>
                O que é Clash Royale?
              </h2>
            </Reveal>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48, alignItems: "start" }}>
              <Reveal delay={0.05}>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, fontSize: 15, color: "rgba(255,255,255,0.6)", lineHeight: 1.8 }}>
                  <p>
                    <strong style={{ color: "#fff" }}>Clash Royale</strong> é um jogo mobile de estratégia em tempo real da Supercell — a mesma empresa de Clash of Clans. Com mais de <strong style={{ color: "#fff" }}>100 milhões de jogadores</strong>, é um dos games mobile mais competitivos do mundo.
                  </p>
                  <p>
                    Cada partida dura <strong style={{ color: "#fff" }}>3 minutos</strong>. Dois jogadores constroem um deck com <strong style={{ color: "#fff" }}>8 cartas</strong> escolhidas entre as 168 disponíveis e tentam destruir a torre do adversário.
                  </p>
                  <p>
                    Cada carta custa <strong style={{ color: "#a78bfa" }}>elixir</strong> — um recurso que regenera automaticamente. Gastar elixir na hora certa, escolher as cartas certas e prever o deck do adversário é o que separa um bom jogador dos demais.
                  </p>
                  <p>
                    Com 168 cartas e combinações quase infinitas de deck, analisar o "meta" — as estratégias mais eficazes do momento — é um problema genuíno de <strong style={{ color: "#fff" }}>Data Science</strong>. É isso que esse projeto resolve.
                  </p>
                </div>
              </Reveal>

              {/* Live card leaderboard */}
              <Reveal delay={0.12}>
                <div>
                  <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(255,255,255,0.3)", marginBottom: 12 }}>
                    Top cartas por win rate — agora
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(topCards ?? []).slice(0, 7).map((card, i) => (
                      <div key={card.card_id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}>
                        <span style={{ fontSize: 11, fontFamily: "monospace", color: "rgba(255,255,255,0.2)", width: 14, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                        <img src={card.icon_url} alt={card.card_name} width={36} height={36} style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.5))", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: "#fff" }}>{card.card_name}</span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#4ade80", marginLeft: 8, flexShrink: 0 }}>{(card.win_rate * 100).toFixed(1)}%</span>
                          </div>
                          <div style={{ marginTop: 5, height: 3, borderRadius: 99, background: "rgba(255,255,255,0.07)" }}>
                            <motion.div
                              initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, (card.win_rate - 0.45) / 0.15 * 100))}%` }}
                              transition={{ duration: 0.8, delay: i * 0.08, ease: "easeOut" }}
                              style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#4ade80,#22c55e)" }}
                            />
                          </div>
                        </div>
                        <div style={{ width: 26, height: 26, borderRadius: 7, background: ELIXIR_COLOR[card.elixir] ?? "#7c3aed", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0 }}>
                          {card.elixir}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p style={{ fontSize: 11, marginTop: 10, color: "rgba(255,255,255,0.2)" }}>
                    {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas no período · Wilson CI aplicado` : "carregando..."}
                  </p>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── FEATURES ── */}
        <section style={{ background: "#080e1a", padding: "80px 24px", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
          <div style={{ maxWidth: 1000, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 48 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 10 }}>
                  <Database size={15} style={{ color: "#a78bfa" }} />
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#a78bfa" }}>Funcionalidades</span>
                </div>
                <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.4rem)", fontWeight: 800, letterSpacing: "-0.02em" }}>O que você encontra aqui</h2>
                <p style={{ fontSize: 15, color: "rgba(255,255,255,0.4)", marginTop: 8 }}>14 páginas de análise com dados reais</p>
              </div>
            </Reveal>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 12 }}>
              {[
                { icon: BarChart2, title: "Card Meta",        color: "#7c3aed", desc: "Win rate e popularidade das 168 cartas com Wilson Confidence Interval — ranking estatisticamente robusto por faixa de troféus." },
                { icon: Swords,    title: "Matchup Matrix",   color: "#2563eb", desc: "Confrontos diretos: carta A vence carta B em X% das vezes. Calculado sobre milhões de batalhas reais." },
                { icon: Star,      title: "Tier List",        color: "#d97706", desc: "Classificação S/A/B/C/D por win rate estatístico. Filtre por arena ou faixa de troféus." },
                { icon: TrendingUp,title: "Card Trending",    color: "#059669", desc: "Risers e fallers — cartas que subiram ou caíram no meta nas últimas 24h com delta de win rate." },
                { icon: Users,     title: "Perfil de Jogador",color: "#dc2626", desc: "Busca qualquer jogador pelo #TAG: deck atual, coleção completa, histórico e arquétipo (Ciclo/Beatdown/Controle)." },
                { icon: Zap,       title: "Deck Recommender", color: "#8b5cf6", desc: "Dado o nível das suas cartas, qual deck você pode jogar no meta atual? Sistema de recomendação baseado nos dados." },
                { icon: Trophy,    title: "Path of Legends",  color: "#d97706", desc: "Dados específicos do ladder competitivo de alto nível — análise do meta do top de troféus." },
                { icon: Shield,    title: "Card Counters",    color: "#2563eb", desc: "Qual é a melhor resposta para cada carta? Counters calculados por win rate em confronto direto." },
                { icon: Database,  title: "15+ Hipóteses",    color: "#059669", desc: "Elixir vs vitória, arquétipos por faixa, vantagem de nível, diversidade do meta, ciclo rápido e mais." },
              ].map(({ icon: Icon, title, desc, color }, i) => (
                <Reveal key={title} delay={i * 0.04}>
                  <SpotlightCard style={{ padding: 20, borderRadius: 14, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)", height: "100%" }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: `${color}1a`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
                      <Icon size={16} style={{ color }} />
                    </div>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: "#fff", marginBottom: 6 }}>{title}</h3>
                    <p style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.65 }}>{desc}</p>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── TECH ── */}
        <section style={{ background: "#0a1220", padding: "80px 24px", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
          <div style={{ maxWidth: 900, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Zap size={15} style={{ color: "#a78bfa" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#a78bfa" }}>Engenharia</span>
              </div>
              <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.4rem)", fontWeight: 800, marginBottom: 6, letterSpacing: "-0.02em" }}>Construído de ponta a ponta</h2>
              <p style={{ fontSize: 15, color: "rgba(255,255,255,0.4)", marginBottom: 40 }}>Backend, frontend, pipeline e infra — por uma pessoa só.</p>
            </Reveal>

            {/* Pipeline flow */}
            <Reveal delay={0.08}>
              <div style={{ fontFamily: "monospace", fontSize: 13, lineHeight: 2.2, background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: "24px 28px", marginBottom: 28 }}>
                {[
                  { dot: "#f59e0b", label: "Supercell API",          detail: "→  dados oficiais de batalhas (IP fixo no Railway)" },
                  { dot: "#a78bfa", label: "Crawler BFS (Python)",   detail: "→  busca em largura pelo grafo social de jogadores" },
                  { dot: "#38bdf8", label: "PostgreSQL (Railway)",    detail: "→  3.26M+ batalhas indexadas por tempo e troféus" },
                  { dot: "#34d399", label: "FastAPI + SQLAlchemy",    detail: "→  30+ endpoints REST, analytics via SQL puro" },
                  { dot: "#fb923c", label: "React + TanStack Query",  detail: "→  SPA com cache inteligente e dark/light mode" },
                  { dot: "#a78bfa", label: "Vercel CDN",              detail: "→  deploy automático via push no GitHub" },
                ].map(({ dot, label, detail }, i, arr) => (
                  <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 10, flexShrink: 0 }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: dot }} />
                      {i < arr.length - 1 && <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.1)", marginTop: 2 }} />}
                    </div>
                    <div>
                      <span style={{ color: "#fff", fontWeight: 600 }}>{label}</span>
                      <span style={{ color: "rgba(255,255,255,0.35)" }}> {detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
              {[
                { icon: BarChart2,        color: "#7c3aed", title: "Wilson CI",           desc: "Ranking estatístico robusto para amostras pequenas" },
                { icon: Database,         color: "#2563eb", title: "SQL puro",             desc: "Window functions e CTEs — sem pandas em produção" },
                { icon: Zap,             color: "#d97706", title: "Cache no startup",      desc: "Queries pré-computadas, refresh automático a cada 2h" },
                { icon: CircleDollarSign, color: "#059669", title: "~$5/mês de infra",     desc: "Railway Hobby + Vercel free — sem overhead desnecessário" },
              ].map(({ icon: Icon, color, title, desc }, i) => (
                <Reveal key={title} delay={i * 0.06}>
                  <SpotlightCard style={{ padding: 18, borderRadius: 14, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                    <div style={{ width: 34, height: 34, borderRadius: 9, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                      <Icon size={15} style={{ color }} />
                    </div>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "#fff", marginBottom: 4 }}>{title}</p>
                    <p style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", lineHeight: 1.6 }}>{desc}</p>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── AUTOR ── */}
        <section style={{ background: "#080e1a", padding: "80px 24px" }}>
          <div style={{ maxWidth: 560, margin: "0 auto", textAlign: "center" }}>
            <Reveal>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: "linear-gradient(135deg,#7c3aed,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800, color: "#fff", margin: "0 auto 20px" }}>GJ</div>
              <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, marginBottom: 10, letterSpacing: "-0.02em" }}>Gleidison Jr</h2>
              <p style={{ fontSize: 15, color: "rgba(255,255,255,0.5)", lineHeight: 1.8, marginBottom: 28 }}>
                Desenvolvedor apaixonado por Data Science e engenharia de software. Royale Analytics foi construído do zero para demonstrar habilidades em pipeline de dados, APIs RESTful e visualização — aplicadas a um problema real.
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                <a href="https://www.linkedin.com/in/gleidisonjr/" target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "#0a66c2", color: "#fff", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
                  <IconLinkedin size={16} /> LinkedIn
                </a>
                <a href="https://github.com/Gleidisonjr" target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
                  <IconGithub size={16} /> GitHub
                </a>
                <a href="https://github.com/Gleidisonjr/royale-analytics" target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
                  <ExternalLink size={15} /> Código-fonte
                </a>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── CTA FINAL ── */}
        <section style={{ background: "linear-gradient(135deg,#4c1d95 0%,#1e3a8a 100%)", padding: "64px 24px", textAlign: "center" }}>
          <Reveal>
            <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, marginBottom: 8, letterSpacing: "-0.02em" }}>Pronto para explorar os dados?</h2>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.65)", marginBottom: 28 }}>
              {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais.` : "3.26M+ batalhas reais."} Sem conta. Sem cadastro.
            </p>
            <button onClick={() => nav("/dashboard")} style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 28px", borderRadius: 12, background: "#fff", color: "#4c1d95", fontSize: 15, fontWeight: 700, border: "none", cursor: "pointer" }}>
              Abrir o Dashboard <ArrowRight size={16} />
            </button>
          </Reveal>
        </section>

        {/* ── FOOTER ── */}
        <footer style={{ background: "#040810", padding: "14px 24px", textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.2)" }}>
          Royale Analytics · Dados via API oficial Supercell · Not affiliated with Supercell ·{" "}
          <a href="https://github.com/Gleidisonjr/royale-analytics" target="_blank" rel="noopener noreferrer" style={{ color: "rgba(255,255,255,0.3)", textDecoration: "none" }}>
            Ver código no GitHub
          </a>
        </footer>
      </div>
    </>
  );
}
