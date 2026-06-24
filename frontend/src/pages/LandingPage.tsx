import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView, animate } from "framer-motion";
import {
  Swords, ExternalLink, Database, TrendingUp, Users,
  Zap, Shield, Star, ArrowRight, Moon, Sun, ChevronDown,
  Trophy, BarChart2, CircleDollarSign,
} from "lucide-react";
import { metaApi } from "../lib/api";
import type { CardStat } from "../lib/api";

/* ─── SVG icons ───────────────────────────────────────────────── */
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

/* ─── Particles ───────────────────────────────────────────────── */
function ParticlesCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize(); window.addEventListener("resize", resize);
    type P = { x: number; y: number; r: number; o: number; vx: number; vy: number };
    const pts: P[] = Array.from({ length: 65 }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: Math.random() * 1.2 + 0.3, o: Math.random() * 0.25 + 0.04,
      vx: (Math.random() - .5) * .2, vy: (Math.random() - .5) * .2,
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
  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: .45 }} />;
}

/* ─── Marquee ─────────────────────────────────────────────────── */
function Marquee({ cards, reverse = false, speed = 42 }: { cards: CardStat[]; reverse?: boolean; speed?: number }) {
  const items = [...cards, ...cards, ...cards];
  return (
    <div className="marquee-row" style={{ overflow: "hidden", WebkitMaskImage: "linear-gradient(to right,transparent,black 8%,black 92%,transparent)" }}>
      <div className="marquee-inner" style={{
        display: "flex", gap: 8, width: "max-content",
        animation: `${reverse ? "mq-r" : "mq-l"} ${speed}s linear infinite`,
      }}>
        {items.map((c, i) => (
          <div key={i} className="mq-card" style={{
            width: 54, height: 66, borderRadius: 10, flexShrink: 0,
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "border-color .2s, transform .2s",
          }}>
            <img src={c.icon_url} alt="" width={42} height={42}
              style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.55))" }} draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── NumberTicker ────────────────────────────────────────────── */
function NumberTicker({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  useEffect(() => {
    if (!inView) return;
    const ctrl = animate(0, to, {
      duration: 2.4, ease: [0, 0, .2, 1],
      onUpdate(v) { if (ref.current) ref.current.textContent = v.toFixed(decimals).replace(".", ",") + suffix; },
    });
    return () => ctrl.stop();
  }, [inView, to, suffix, decimals]);
  return <span ref={ref} style={{ fontVariantNumeric: "tabular-nums" }}>0{suffix}</span>;
}

/* ─── SpotlightCard ───────────────────────────────────────────── */
function SpotlightCard({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  const [pos, setPos] = useState({ x: 0, y: 0, on: false });
  return (
    <div className="scard"
      style={{ position: "relative", transition: "transform .2s ease, border-color .2s", ...style }}
      onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); setPos({ x: e.clientX - r.left, y: e.clientY - r.top, on: true }); }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = "translateY(-3px)"; (e.currentTarget as HTMLElement).style.borderColor = "rgba(124,58,237,0.35)"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = ""; (e.currentTarget as HTMLElement).style.borderColor = "rgba(255,255,255,0.07)"; setPos(p => ({ ...p, on: false })); }}>
      <div style={{
        position: "absolute", inset: 0, borderRadius: "inherit", pointerEvents: "none", zIndex: 0,
        background: pos.on ? `radial-gradient(340px circle at ${pos.x}px ${pos.y}px,rgba(124,58,237,0.13),transparent 70%)` : "none",
        transition: "background .08s",
      }} />
      <div style={{ position: "relative", zIndex: 1 }}>{children}</div>
    </div>
  );
}

/* ─── Reveal on scroll ────────────────────────────────────────── */
function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return (
    <motion.div ref={ref} initial={{ opacity: 0, y: 26 }} animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: .5, ease: "easeOut", delay }}>
      {children}
    </motion.div>
  );
}

/* ─── DashboardMockup ─────────────────────────────────────────── */
function DashboardMockup({ cards, totalBattles }: { cards: CardStat[]; totalBattles: number }) {
  const top5 = cards.slice(0, 5);
  return (
    <motion.div
      initial={{ opacity: 0, x: 28, y: 12 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: .7, delay: .3, ease: [0, 0, .2, 1] }}
      style={{ position: "relative" }}>

      {/* Glow behind the card */}
      <div style={{
        position: "absolute", inset: -40, borderRadius: "50%",
        background: "radial-gradient(ellipse,rgba(124,58,237,0.22) 0%,transparent 70%)",
        pointerEvents: "none",
      }} />

      {/* Main card */}
      <div style={{
        position: "relative",
        background: "linear-gradient(145deg,#16202a,#0d1117)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 20,
        padding: "20px 20px 16px",
        boxShadow: "0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(124,58,237,0.12)",
        minWidth: 310,
      }}>
        {/* Card header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "rgba(255,255,255,0.3)", margin: 0 }}>
              Card Meta
            </p>
            <p style={{ fontSize: 14, fontWeight: 700, color: "#fff", margin: "3px 0 0" }}>Top 5 Win Rate</p>
          </div>
          <div style={{
            display: "flex", alignItems: "center", gap: 5, padding: "4px 10px",
            borderRadius: 8, background: "rgba(240,180,41,0.12)", border: "1px solid rgba(240,180,41,0.25)",
          }}>
            <Trophy size={11} style={{ color: "#f0b429" }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "#f0b429" }}>7000+</span>
          </div>
        </div>

        {/* Card rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {top5.map((card, i) => {
            const wr = (card.win_rate * 100).toFixed(1);
            const barPct = Math.max(0, Math.min(100, (card.win_rate - .45) / .15 * 100));
            const isTop = i < 3;
            return (
              <div key={card.card_id} style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "8px 11px", borderRadius: 11,
                background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <span style={{ fontSize: 10, fontFamily: "monospace", color: "rgba(255,255,255,0.22)", width: 12, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                <img src={card.icon_url} alt={card.card_name} width={30} height={30}
                  style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.5))", flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#f0f6fc", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {card.card_name}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: isTop ? "#4ade80" : "#8b9499", marginLeft: 8, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                      {wr}%
                    </span>
                  </div>
                  <div style={{ marginTop: 4, height: 2, borderRadius: 99, background: "rgba(255,255,255,0.07)" }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${barPct}%` }}
                      transition={{ duration: .9, delay: .4 + i * .08, ease: "easeOut" }}
                      style={{ height: "100%", borderRadius: 99, background: isTop ? "linear-gradient(90deg,#4ade80,#22c55e)" : "rgba(139,148,153,0.5)" }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80", display: "inline-block", animation: "pulse-dot 2s ease-in-out infinite", flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.25)" }}>
            {(totalBattles / 1_000_000).toFixed(2)}M batalhas · Wilson CI
          </span>
        </div>
      </div>

      {/* Floating badge */}
      <motion.div
        initial={{ opacity: 0, scale: .8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: .5, delay: .7 }}
        style={{
          position: "absolute", top: -12, right: -12,
          background: "linear-gradient(135deg,#7c3aed,#6d28d9)",
          border: "1px solid rgba(167,139,250,0.35)",
          borderRadius: 12, padding: "5px 11px",
          fontSize: 11, fontWeight: 700, color: "#fff",
          boxShadow: "0 4px 16px rgba(124,58,237,0.45)",
        }}>
        Ao vivo
      </motion.div>
    </motion.div>
  );
}

const ELIXIR_COLOR: Record<number, string> = {
  1: "#a855f7", 2: "#9333ea", 3: "#7c3aed", 4: "#6d28d9", 5: "#5b21b6", 6: "#4c1d95", 7: "#3b0764", 8: "#2e1065",
};

/* ─── LandingPage ─────────────────────────────────────────────── */
export function LandingPage() {
  const nav = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem("theme", dark ? "dark" : "light"); }, [dark]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary, staleTime: 5 * 60 * 1000 });
  const { data: allCards } = useQuery({ queryKey: ["cards-mq"], queryFn: () => metaApi.cards({ limit: 50, sort_by: "games_played" }), staleTime: 10 * 60 * 1000 });
  const { data: topCards } = useQuery({ queryKey: ["cards-top"], queryFn: () => metaApi.cards({ limit: 7, sort_by: "win_rate" }), staleTime: 10 * 60 * 1000 });

  const row1 = allCards?.slice(0, 25) ?? [];
  const row2 = allCards?.slice(25, 50) ?? [];
  const total = summary?.total_battles ?? 3261000;

  return (
    <>
      <style>{`
        @keyframes mq-l   { from{transform:translateX(0)} to{transform:translateX(-33.333%)} }
        @keyframes mq-r   { from{transform:translateX(-33.333%)} to{transform:translateX(0)} }
        @keyframes pulse-dot { 0%,100%{opacity:.5;transform:scale(1)} 50%{opacity:1;transform:scale(1.25)} }
        @keyframes beam-rot  { from{--beam-angle:0deg} to{--beam-angle:360deg} }
        @keyframes float-1   { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(18px,-22px) scale(1.04)} }
        @keyframes float-2   { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(-14px,18px) scale(.97)} }
        @keyframes float-3   { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(10px,14px) scale(1.03)} }

        .marquee-row:hover .marquee-inner { animation-play-state:paused }
        .mq-card:hover { border-color:rgba(167,139,250,0.4)!important; transform:scale(1.08) }

        .hero-grid {
          background-image:
            linear-gradient(rgba(255,255,255,0.025) 1px,transparent 1px),
            linear-gradient(90deg,rgba(255,255,255,0.025) 1px,transparent 1px);
          background-size:44px 44px;
        }

        .cta-btn { position:relative; overflow:hidden; }
        .cta-btn::before {
          content:""; position:absolute; inset:-1px; border-radius:inherit;
          background:conic-gradient(from 0deg,transparent 0%,rgba(167,139,250,.6) 20%,transparent 40%);
          animation:beam-rot 3s linear infinite; opacity:0; transition:opacity .3s;
        }
        .cta-btn:hover::before { opacity:1 }

        @media(max-width:900px){
          .hero-split { grid-template-columns:1fr!important }
          .hero-mockup { display:none!important }
          .hero-content { text-align:center!important }
          .hero-ctas { justify-content:center!important }
          .hero-stats { justify-content:center!important }
        }
        @media(max-width:768px){
          .cr-split  { grid-template-columns:1fr!important }
          .tech-grid { grid-template-columns:1fr 1fr!important }
          .feat-grid { grid-template-columns:1fr!important }
          .hero-stats { gap:20px 28px!important }
          .nav-links  { display:none }
        }
        @media(max-width:480px){
          .tech-grid { grid-template-columns:1fr!important }
        }
      `}</style>

      <div style={{ fontFamily: "'Geist Variable',system-ui,sans-serif", color: "#fff" }}>

        {/* ── NAV ── */}
        <nav style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 28px", height: 56,
          background: scrolled ? "rgba(6,11,22,.93)" : "rgba(6,11,22,.55)",
          backdropFilter: "blur(16px)",
          borderBottom: scrolled ? "1px solid rgba(255,255,255,0.1)" : "1px solid rgba(255,255,255,0.04)",
          transition: "background .3s, border-color .3s",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={13} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 700, fontSize: 15 }}>
              Royale<span style={{ color: "#a78bfa" }}>Analytics</span>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div className="nav-links" style={{ display: "flex", alignItems: "center", gap: 14 }}>
              {[
                { href: "https://github.com/Gleidisonjr", icon: <IconGithub size={15} />, label: "GitHub" },
                { href: "https://www.linkedin.com/in/gleidisonjr/", icon: <IconLinkedin size={15} />, label: "LinkedIn" },
              ].map(({ href, icon, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.5)", textDecoration: "none", transition: "color .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "#fff")}
                  onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}>
                  {icon} <span>{label}</span>
                </a>
              ))}
            </div>
            <button onClick={() => setDark(d => !d)} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.65)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "background .15s" }}>
              {dark ? <Sun size={13} /> : <Moon size={13} />}
            </button>
            <button onClick={() => nav("/dashboard")} className="cta-btn" style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 16px", borderRadius: 8, background: "#7c3aed", color: "#fff", fontSize: 13, fontWeight: 600, border: "1px solid rgba(167,139,250,.3)", cursor: "pointer" }}>
              Abrir App <ArrowRight size={13} />
            </button>
          </div>
        </nav>

        {/* ── HERO ── */}
        <section className="hero-grid" style={{
          minHeight: "100dvh", background: "#060b16",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          position: "relative", overflow: "hidden", paddingTop: 56,
        }}>
          <ParticlesCanvas />

          {/* Aurora blobs */}
          <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
            <div style={{ position: "absolute", top: "8%", left: "5%", width: 520, height: 520, borderRadius: "50%", background: "rgba(124,58,237,0.14)", filter: "blur(100px)", animation: "float-1 9s ease-in-out infinite" }} />
            <div style={{ position: "absolute", top: "50%", right: "5%", width: 380, height: 380, borderRadius: "50%", background: "rgba(37,99,235,0.11)", filter: "blur(85px)", animation: "float-2 11s ease-in-out infinite" }} />
            <div style={{ position: "absolute", bottom: "10%", left: "40%", width: 320, height: 320, borderRadius: "50%", background: "rgba(167,139,250,0.09)", filter: "blur(75px)", animation: "float-3 13s ease-in-out infinite" }} />
          </div>

          {/* Split layout */}
          <div className="hero-split" style={{
            position: "relative", zIndex: 1, width: "100%", maxWidth: 1100,
            padding: "0 28px", display: "grid", gridTemplateColumns: "1fr 1fr",
            gap: 56, alignItems: "center",
          }}>
            {/* Left: content */}
            <div className="hero-content">
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 999,
                  background: "rgba(124,58,237,0.16)", border: "1px solid rgba(124,58,237,0.3)",
                  fontSize: 12, fontWeight: 600, color: "#a78bfa", marginBottom: 22,
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#a78bfa", display: "inline-block", animation: "pulse-dot 2s ease-in-out infinite" }} />
                  Dados reais · Atualizado automaticamente
                </div>
              </motion.div>

              <motion.h1 initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, delay: .08 }}
                style={{ fontSize: "clamp(2rem,4.2vw,3.4rem)", fontWeight: 800, lineHeight: 1.1, margin: "0 0 18px", letterSpacing: "-.03em" }}>
                Data Science aplicada ao{" "}
                <span style={{ background: "linear-gradient(135deg,#c4b5fd,#7c3aed,#6d28d9)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                  Clash Royale
                </span>
              </motion.h1>

              <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55, delay: .15 }}
                style={{ fontSize: 15, color: "rgba(255,255,255,0.48)", lineHeight: 1.8, marginBottom: 34 }}>
                Quais cartas dominam o meta hoje? Qual a melhor resposta para o Hog Rider?
                Esse projeto responde com dados reais — não opiniões.
              </motion.p>

              {/* Stats */}
              <motion.div className="hero-stats" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .22 }}
                style={{ display: "flex", flexWrap: "wrap", gap: "16px 36px", marginBottom: 34 }}>
                {[
                  { label: "Batalhas analisadas", node: <><NumberTicker to={total / 1_000_000} suffix="M" decimals={2} /></> },
                  { label: "Cartas rastreadas", node: <NumberTicker to={summary?.total_cards ?? 168} /> },
                  { label: "Janela de dados", node: <span style={{ fontVariantNumeric: "tabular-nums" }}>30 dias</span> },
                ].map(({ label, node }) => (
                  <div key={label} style={{ textAlign: "left" }}>
                    <p style={{ fontSize: "clamp(1.4rem,2.5vw,2.2rem)", fontWeight: 800, margin: 0, color: "#fff", letterSpacing: "-.02em", fontVariantNumeric: "tabular-nums" }}>
                      {node}
                    </p>
                    <p style={{ fontSize: 11, color: "rgba(255,255,255,0.32)", marginTop: 4, letterSpacing: ".03em" }}>{label}</p>
                  </div>
                ))}
              </motion.div>

              {/* CTAs */}
              <motion.div className="hero-ctas" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .3 }}
                style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button onClick={() => nav("/dashboard")} className="cta-btn"
                  style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 26px", borderRadius: 12, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", fontSize: 14, fontWeight: 700, border: "1px solid rgba(167,139,250,.25)", cursor: "pointer" }}>
                  Explorar o Dashboard <ArrowRight size={15} />
                </button>
                <a href="https://api-production-c53d.up.railway.app/docs" target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 26px", borderRadius: 12, background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,.85)", fontSize: 14, fontWeight: 600, border: "1px solid rgba(255,255,255,0.1)", textDecoration: "none", transition: "background .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.1)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}>
                  <ExternalLink size={14} /> API Docs
                </a>
              </motion.div>
            </div>

            {/* Right: dashboard mockup */}
            <div className="hero-mockup" style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
              {topCards && topCards.length > 0 ? (
                <DashboardMockup cards={topCards} totalBattles={total} />
              ) : (
                /* Skeleton while loading */
                <div style={{ width: 320, height: 280, borderRadius: 20, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", animation: "pulse-dot 2s ease-in-out infinite" }} />
              )}
            </div>
          </div>

          {/* Scroll cue */}
          <motion.div style={{ position: "absolute", bottom: 28, left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, color: "rgba(255,255,255,0.2)" }}
            animate={{ y: [0, 7, 0] }} transition={{ repeat: Infinity, duration: 2.4, ease: "easeInOut" }}>
            <span style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase" }}>scroll</span>
            <ChevronDown size={14} />
          </motion.div>
        </section>

        {/* ── MARQUEE ── */}
        {allCards && allCards.length > 0 && (
          <section style={{ background: "#0b1221", padding: "22px 0 16px", borderTop: "1px solid rgba(255,255,255,0.04)", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Marquee cards={row1} />
              <Marquee cards={row2.length > 0 ? row2 : row1} reverse />
            </div>
            <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.18)", marginTop: 12, letterSpacing: ".1em", textTransform: "uppercase" }}>
              {summary?.total_cards ?? 168} cartas rastreadas em tempo real · passe o mouse para pausar
            </p>
          </section>
        )}

        {/* ── O QUE É CR ── */}
        <section style={{ background: "#080f1c", padding: "88px 24px" }}>
          <div style={{ maxWidth: 1020, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Shield size={14} style={{ color: "#a78bfa" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".12em", textTransform: "uppercase", color: "#a78bfa" }}>Contexto do jogo</span>
              </div>
              <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.6rem)", fontWeight: 800, marginBottom: 44, letterSpacing: "-.025em" }}>
                O que é Clash Royale?
              </h2>
            </Reveal>

            <div className="cr-split" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 52, alignItems: "start" }}>
              <Reveal delay={.05}>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, fontSize: 15, color: "rgba(255,255,255,0.55)", lineHeight: 1.82 }}>
                  <p><strong style={{ color: "#fff" }}>Clash Royale</strong> é um jogo mobile de estratégia em tempo real da Supercell com mais de <strong style={{ color: "#fff" }}>100 milhões de jogadores</strong>. É um dos games mobile mais competitivos do mundo.</p>
                  <p>Cada partida dura <strong style={{ color: "#fff" }}>3 minutos</strong>. Dois jogadores montam um deck com <strong style={{ color: "#fff" }}>8 cartas</strong> de 168 disponíveis e tentam destruir a torre do adversário.</p>
                  <p>Cada carta custa <strong style={{ color: "#a78bfa" }}>elixir</strong> — um recurso que regenera automaticamente. Gastar na hora certa e antecipar o deck do adversário é o que define um bom jogador.</p>
                  <p>Com 168 cartas e combinações quase infinitas, analisar o "meta" é um problema genuíno de <strong style={{ color: "#fff" }}>Data Science</strong>. É isso que esse projeto resolve.</p>
                </div>
              </Reveal>

              {/* Live leaderboard */}
              <Reveal delay={.12}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80", display: "inline-block", animation: "pulse-dot 2s ease-in-out infinite" }} />
                    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "rgba(255,255,255,0.3)" }}>Top cartas por win rate — ao vivo</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {(topCards ?? []).map((card, i) => (
                      <div key={card.card_id} style={{
                        display: "flex", alignItems: "center", gap: 11, padding: "9px 13px", borderRadius: 11,
                        background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.06)", transition: "background .15s",
                      }}
                        onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.035)")}>
                        <span style={{ fontSize: 11, fontFamily: "monospace", color: "rgba(255,255,255,0.2)", width: 14, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                        <img src={card.icon_url} alt={card.card_name} width={34} height={34}
                          style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.5))", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: "#fff" }}>{card.card_name}</span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#4ade80", marginLeft: 8, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                              {(card.win_rate * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div style={{ marginTop: 4, height: 3, borderRadius: 99, background: "rgba(255,255,255,0.06)" }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(0, Math.min(100, (card.win_rate - .45) / .15 * 100))}%` }}
                              transition={{ duration: .9, delay: i * .07, ease: "easeOut" }}
                              style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#4ade80,#22c55e)" }} />
                          </div>
                        </div>
                        <div style={{ width: 24, height: 24, borderRadius: 7, flexShrink: 0, background: ELIXIR_COLOR[card.elixir] ?? "#7c3aed", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: "#fff" }}>
                          {card.elixir}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p style={{ fontSize: 11, marginTop: 9, color: "rgba(255,255,255,0.18)" }}>
                    {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas · Wilson CI aplicado` : "carregando..."}
                  </p>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── FEATURES ── */}
        <section style={{ background: "#060b16", padding: "88px 24px" }}>
          <div style={{ maxWidth: 1020, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 52 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 10 }}>
                  <Database size={14} style={{ color: "#a78bfa" }} />
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".12em", textTransform: "uppercase", color: "#a78bfa" }}>Funcionalidades</span>
                </div>
                <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.6rem)", fontWeight: 800, letterSpacing: "-.025em" }}>O que você encontra aqui</h2>
                <p style={{ fontSize: 15, color: "rgba(255,255,255,0.38)", marginTop: 8 }}>14 páginas de análise com dados reais</p>
              </div>
            </Reveal>

            <div className="feat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(290px,1fr))", gap: 10 }}>
              {[
                { icon: BarChart2, c: "#7c3aed", t: "Card Meta", d: "Win rate e popularidade das 168 cartas com Wilson Confidence Interval — ranking estatisticamente robusto por faixa de troféus." },
                { icon: Swords, c: "#2563eb", t: "Matchup Matrix", d: "Confrontos diretos: carta A vence carta B em X% das vezes. Calculado sobre milhões de batalhas reais." },
                { icon: Star, c: "#d97706", t: "Tier List", d: "Classificação S/A/B/C/D por win rate estatístico. Filtre por arena ou faixa de troféus." },
                { icon: TrendingUp, c: "#059669", t: "Card Trending", d: "Risers e fallers — cartas que subiram ou caíram no meta nas últimas 24h com delta de win rate." },
                { icon: Users, c: "#dc2626", t: "Perfil de Jogador", d: "Busca qualquer jogador pelo #TAG: deck atual, coleção completa, histórico e arquétipo (Ciclo/Beatdown/Controle)." },
                { icon: Zap, c: "#8b5cf6", t: "Deck Recommender", d: "Dado o nível das suas cartas, qual deck você pode jogar no meta atual? Recomendação baseada em dados." },
                { icon: Trophy, c: "#d97706", t: "Path of Legends", d: "Dados do ladder competitivo de alto nível — análise do meta dos melhores jogadores do mundo." },
                { icon: Shield, c: "#2563eb", t: "Card Counters", d: "Qual é a melhor resposta para cada carta? Counters calculados por win rate em confronto direto." },
                { icon: Database, c: "#059669", t: "15+ Hipóteses", d: "Elixir vs vitória, arquétipos por faixa, vantagem de nível, diversidade do meta, ciclo rápido e mais." },
              ].map(({ icon: Icon, c, t, d }, i) => (
                <Reveal key={t} delay={i * .04}>
                  <SpotlightCard style={{ padding: 20, borderRadius: 14, background: "rgba(255,255,255,0.028)", border: "1px solid rgba(255,255,255,0.07)", height: "100%" }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: `${c}18`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
                      <Icon size={16} style={{ color: c }} />
                    </div>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: "#fff", marginBottom: 6 }}>{t}</h3>
                    <p style={{ fontSize: 13, color: "rgba(255,255,255,0.42)", lineHeight: 1.68 }}>{d}</p>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── TECH ── */}
        <section style={{ background: "#080f1c", padding: "88px 24px" }}>
          <div style={{ maxWidth: 900, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Zap size={14} style={{ color: "#a78bfa" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".12em", textTransform: "uppercase", color: "#a78bfa" }}>Engenharia</span>
              </div>
              <h2 style={{ fontSize: "clamp(1.6rem,3vw,2.6rem)", fontWeight: 800, marginBottom: 6, letterSpacing: "-.025em" }}>
                Construído de ponta a ponta
              </h2>
              <p style={{ fontSize: 15, color: "rgba(255,255,255,0.38)", marginBottom: 40 }}>
                Backend, frontend, pipeline e infra — por uma pessoa só.
              </p>
            </Reveal>

            <Reveal delay={.08}>
              <div style={{ fontFamily: "monospace", fontSize: 13, lineHeight: 2.3, background: "rgba(0,0,0,0.38)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 16, padding: "24px 28px", marginBottom: 24 }}>
                {[
                  { dot: "#f59e0b", label: "Supercell API", detail: "→  dados oficiais de batalhas (IP fixo no Railway)" },
                  { dot: "#a78bfa", label: "Crawler BFS (Python)", detail: "→  busca em largura pelo grafo social de jogadores" },
                  { dot: "#38bdf8", label: "PostgreSQL (Railway)", detail: "→  3.26M+ batalhas indexadas por tempo e troféus" },
                  { dot: "#34d399", label: "FastAPI + SQLAlchemy", detail: "→  30+ endpoints REST, analytics via SQL puro" },
                  { dot: "#fb923c", label: "React + TanStack Query", detail: "→  SPA com cache inteligente e dark/light mode" },
                  { dot: "#a78bfa", label: "Vercel CDN", detail: "→  deploy automático via push no GitHub" },
                ].map(({ dot, label, detail }, i, arr) => (
                  <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 10, flexShrink: 0 }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: dot }} />
                      {i < arr.length - 1 && <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.08)", marginTop: 2 }} />}
                    </div>
                    <div>
                      <span style={{ color: "#fff", fontWeight: 600 }}>{label}</span>
                      <span style={{ color: "rgba(255,255,255,0.32)" }}> {detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>

            <div className="tech-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
              {[
                { icon: BarChart2, c: "#7c3aed", t: "Wilson CI", d: "Ranking estatístico robusto para amostras pequenas" },
                { icon: Database, c: "#2563eb", t: "SQL puro", d: "Window functions e CTEs — sem pandas em produção" },
                { icon: Zap, c: "#d97706", t: "Cache no startup", d: "Queries pré-computadas, refresh automático a cada 2h" },
                { icon: CircleDollarSign, c: "#059669", t: "~$5/mês de infra", d: "Railway Hobby + Vercel free — sem overhead" },
              ].map(({ icon: Icon, c, t, d }, i) => (
                <Reveal key={t} delay={i * .06}>
                  <SpotlightCard style={{ padding: 18, borderRadius: 14, background: "rgba(255,255,255,0.028)", border: "1px solid rgba(255,255,255,0.07)", height: "100%" }}>
                    <div style={{ width: 32, height: 32, borderRadius: 9, background: `${c}18`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
                      <Icon size={14} style={{ color: c }} />
                    </div>
                    <p style={{ fontSize: 13, fontWeight: 700, color: "#fff", marginBottom: 4 }}>{t}</p>
                    <p style={{ fontSize: 12, color: "rgba(255,255,255,0.38)", lineHeight: 1.6 }}>{d}</p>
                  </SpotlightCard>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── AUTHOR ── */}
        <section style={{ background: "#060b16", padding: "88px 24px" }}>
          <div style={{ maxWidth: 520, margin: "0 auto", textAlign: "center" }}>
            <Reveal>
              <div style={{ width: 60, height: 60, borderRadius: 18, background: "linear-gradient(135deg,#7c3aed,#2563eb)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 800, color: "#fff", margin: "0 auto 18px", letterSpacing: "-.01em" }}>
                GJ
              </div>
              <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, marginBottom: 10, letterSpacing: "-.02em" }}>
                Gleidison Jr
              </h2>
              <p style={{ fontSize: 15, color: "rgba(255,255,255,0.48)", lineHeight: 1.8, marginBottom: 28, maxWidth: 420, margin: "0 auto 28px" }}>
                Desenvolvedor apaixonado por Data Science e engenharia de software.
                Royale Analytics foi construído do zero para demonstrar habilidades em
                pipeline de dados, APIs RESTful e visualização — com um problema real.
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                {[
                  { href: "https://www.linkedin.com/in/gleidisonjr/", bg: "#0a66c2", icon: <IconLinkedin size={15} />, label: "LinkedIn" },
                  { href: "https://github.com/Gleidisonjr", bg: "rgba(255,255,255,0.08)", icon: <IconGithub size={15} />, label: "GitHub" },
                  { href: "https://github.com/Gleidisonjr/royale-analytics", bg: "rgba(255,255,255,0.08)", icon: <ExternalLink size={14} />, label: "Código-fonte" },
                ].map(({ href, bg, icon, label }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 20px", borderRadius: 10, background: bg, color: "#fff", fontSize: 13, fontWeight: 600, textDecoration: "none", border: "1px solid rgba(255,255,255,0.1)", transition: "opacity .15s" }}
                    onMouseEnter={e => (e.currentTarget.style.opacity = ".8")}
                    onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
                    {icon} {label}
                  </a>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── CTA FINAL ── */}
        <section style={{ background: "linear-gradient(135deg,#3b0764 0%,#1e3a8a 100%)", padding: "72px 24px", textAlign: "center" }}>
          <Reveal>
            <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, marginBottom: 8, letterSpacing: "-.02em" }}>
              Pronto para explorar os dados?
            </h2>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.6)", marginBottom: 28 }}>
              {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais.` : "3.26M+ batalhas reais."} Sem conta. Sem cadastro.
            </p>
            <button onClick={() => nav("/dashboard")} className="cta-btn"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 28px", borderRadius: 12, background: "#fff", color: "#3b0764", fontSize: 15, fontWeight: 700, border: "1px solid rgba(255,255,255,0.3)", cursor: "pointer" }}>
              Abrir o Dashboard <ArrowRight size={16} />
            </button>
          </Reveal>
        </section>

        {/* ── FOOTER ── */}
        <footer style={{ background: "#030710", padding: "14px 24px", textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.18)" }}>
          Royale Analytics · Dados via API oficial Supercell · Not affiliated with Supercell ·{" "}
          <a href="https://github.com/Gleidisonjr/royale-analytics" target="_blank" rel="noopener noreferrer"
            style={{ color: "rgba(255,255,255,0.28)", textDecoration: "none" }}>
            Ver código no GitHub
          </a>
        </footer>
      </div>
    </>
  );
}
