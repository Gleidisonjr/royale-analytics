import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView, animate } from "framer-motion";
import {
  ArrowRight, ExternalLink, Moon, Sun,
  Swords, Database, TrendingUp, Users, Zap, Shield,
  Star, Trophy, BarChart2, CircleDollarSign,
} from "lucide-react";
import { metaApi } from "../lib/api";
import type { CardStat } from "../lib/api";

/* ─── SVG ──────────────────────────────────────────────────────── */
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

/* ─── NumberTicker ────────────────────────────────────────────── */
function NumberTicker({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  useEffect(() => {
    if (!inView) return;
    const ctrl = animate(0, to, {
      duration: 1.8, ease: [0, 0, .2, 1],
      onUpdate(v) { if (ref.current) ref.current.textContent = v.toFixed(decimals).replace(".", ",") + suffix; },
    });
    return () => ctrl.stop();
  }, [inView, to, suffix, decimals]);
  return <span ref={ref} style={{ fontVariantNumeric: "tabular-nums" }}>0{suffix}</span>;
}

/* ─── Reveal ──────────────────────────────────────────────────── */
function Reveal({ children, delay = 0, y = 20 }: { children: React.ReactNode; delay?: number; y?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-50px" });
  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: .45, ease: "easeOut", delay }}>
      {children}
    </motion.div>
  );
}

/* ─── CardMosaic — grade de cartas reais ──────────────────────── */
function CardMosaic({ cards }: { cards: CardStat[] }) {
  const shown = cards.slice(0, 6);
  const rots = [-1.8, 1.2, -1.0, 1.5, -0.8, 1.8];
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
      {shown.map((card, i) => (
        <motion.div
          key={card.card_id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .5, delay: .15 + i * .07 }}
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(null)}
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 14,
            padding: "16px 12px 12px",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
            transform: hovered === i ? "rotate(0deg) translateY(-4px) scale(1.04)" : `rotate(${rots[i]}deg)`,
            transition: "transform .25s ease, box-shadow .25s ease, border-color .2s",
            boxShadow: hovered === i
              ? "0 12px 32px rgba(0,0,0,0.12), 0 0 0 2px var(--purple)"
              : "0 2px 8px rgba(0,0,0,0.06)",
            cursor: "default",
          }}>
          <img src={card.icon_url} alt={card.card_name} width={52} height={52}
            style={{ filter: "drop-shadow(0 3px 8px rgba(0,0,0,0.18))", flexShrink: 0 }} />
          <div style={{ textAlign: "center" }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-1)", margin: 0, lineHeight: 1.2 }}>
              {card.card_name}
            </p>
            <p style={{ fontSize: 12, fontWeight: 700, color: "#059669", margin: "4px 0 0", fontVariantNumeric: "tabular-nums" }}>
              {(card.win_rate * 100).toFixed(1)}%
            </p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/* ─── Marquee cards ───────────────────────────────────────────── */
function MarqueeStrip({ cards, reverse = false }: { cards: CardStat[]; reverse?: boolean }) {
  const items = [...cards, ...cards, ...cards];
  return (
    <div className="mq-row" style={{ overflow: "hidden", WebkitMaskImage: "linear-gradient(to right,transparent,black 10%,black 90%,transparent)" }}>
      <div style={{
        display: "flex", gap: 6, width: "max-content",
        animation: `${reverse ? "mq-r" : "mq-l"} 40s linear infinite`,
      }}>
        {items.map((c, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "center", gap: 7,
            padding: "6px 12px 6px 8px",
            borderRadius: 10, border: "1px solid var(--border)",
            background: "var(--surface)", flexShrink: 0,
            fontSize: 12, fontWeight: 500, color: "var(--text-2)",
          }}>
            <img src={c.icon_url} alt="" width={24} height={24}
              style={{ filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.15))" }} draggable={false} />
            {c.card_name}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── LandingPage ─────────────────────────────────────────────── */
export function LandingPage() {
  const nav = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  const { data: summary } = useQuery({ queryKey: ["summary"], queryFn: metaApi.summary, staleTime: 5 * 60 * 1000 });
  const { data: allCards } = useQuery({ queryKey: ["cards-mq"], queryFn: () => metaApi.cards({ limit: 50, sort_by: "games_played" }), staleTime: 10 * 60 * 1000 });
  const { data: topCards } = useQuery({ queryKey: ["cards-top"], queryFn: () => metaApi.cards({ limit: 7, sort_by: "win_rate" }), staleTime: 10 * 60 * 1000 });

  const total = summary?.total_battles ?? 3_261_000;
  const row1 = allCards?.slice(0, 25) ?? [];
  const row2 = allCards?.slice(25, 50) ?? [];

  const ELIXIR_COLOR: Record<number, string> = {
    1: "#a855f7", 2: "#9333ea", 3: "#7c3aed", 4: "#6d28d9",
    5: "#5b21b6", 6: "#4c1d95", 7: "#3b0764", 8: "#2e1065",
  };

  return (
    <>
      <style>{`
        @keyframes mq-l { from{transform:translateX(0)} to{transform:translateX(-33.333%)} }
        @keyframes mq-r { from{transform:translateX(-33.333%)} to{transform:translateX(0)} }
        @keyframes pulse-g { 0%,100%{opacity:.4;transform:scale(1)} 50%{opacity:1;transform:scale(1.3)} }
        .mq-row:hover div { animation-play-state:paused }

        .lp-section-alt { background:var(--surface-2) }
        .lp-section-white { background:var(--bg) }

        .feat-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 20px;
          transition: border-color .2s, box-shadow .2s, transform .2s;
          height: 100%;
        }
        .feat-card:hover {
          border-color: var(--purple);
          box-shadow: 0 4px 20px rgba(124,58,237,0.08);
          transform: translateY(-2px);
        }

        .lp-btn-primary {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 11px 24px; border-radius: 10px;
          background: var(--purple); color: #fff;
          font-size: 14px; font-weight: 600;
          border: none; cursor: pointer;
          transition: opacity .15s;
        }
        .lp-btn-primary:hover { opacity: .88 }

        .lp-btn-ghost {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 11px 24px; border-radius: 10px;
          background: transparent; color: var(--text-1);
          font-size: 14px; font-weight: 600;
          border: 1px solid var(--border); cursor: pointer;
          text-decoration: none;
          transition: border-color .15s, background .15s;
        }
        .lp-btn-ghost:hover { border-color: var(--purple); background: var(--purple-light) }

        .tech-row {
          display: flex; align-items: flex-start; gap: 14px;
          padding: 14px 0;
          border-bottom: 1px solid var(--border);
        }
        .tech-row:last-child { border-bottom: none }

        @media(max-width:860px){
          .hero-grid-cols { grid-template-columns: 1fr !important }
          .hero-mosaic { display:none !important }
          .hero-text { text-align: center !important }
          .hero-ctas { justify-content: center !important }
          .stats-grid { grid-template-columns: repeat(2,1fr) !important }
          .feat-grid  { grid-template-columns: 1fr !important }
          .cr-cols    { grid-template-columns: 1fr !important }
          .tech-cols  { grid-template-columns: 1fr !important }
        }
        @media(max-width:560px){
          .stats-grid { grid-template-columns: 1fr 1fr !important }
          .tech-pills { flex-wrap: wrap !important }
        }
        @media(max-width:640px){
          .nav-links-secondary { display:none !important }
        }

        .feat-bento { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; }
        .feat-bento-hero { grid-column:span 2 }
        @media(max-width:860px){ .feat-bento { grid-template-columns:repeat(2,1fr) !important } .feat-bento-hero { grid-column:span 1 !important } }
        @media(max-width:560px){ .feat-bento { grid-template-columns:1fr !important } }
      `}</style>

      <div style={{ fontFamily: "'Geist Variable', system-ui, sans-serif", color: "var(--text-1)", background: "var(--bg)" }}>

        {/* ── NAV ─────────────────────────────────────────────────── */}
        <nav style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          height: 56, padding: "0 24px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: scrolled ? "var(--bg)" : "transparent",
          borderBottom: scrolled ? "1px solid var(--border)" : "1px solid transparent",
          backdropFilter: scrolled ? "blur(12px)" : "none",
          transition: "background .25s, border-color .25s, backdrop-filter .25s",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: "var(--purple)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={13} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-.01em" }}>
              Royale<span style={{ color: "var(--purple)" }}>Analytics</span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="nav-links-secondary" style={{ display: "flex", alignItems: "center", gap: 16 }}>
              {[
                { href: "https://github.com/Gleidisonjr", icon: <IconGithub size={14} />, label: "GitHub" },
                { href: "https://www.linkedin.com/in/gleidisonjr/", icon: <IconLinkedin size={14} />, label: "LinkedIn" },
              ].map(({ href, icon, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 500, color: "var(--text-2)", textDecoration: "none", transition: "color .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "var(--text-1)")}
                  onMouseLeave={e => (e.currentTarget.style.color = "var(--text-2)")}>
                  {icon} {label}
                </a>
              ))}
            </div>
            <button onClick={() => setDark(d => !d)}
              style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text-2)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "border-color .15s" }}>
              {dark ? <Sun size={13} /> : <Moon size={13} />}
            </button>
            <button onClick={() => nav("/dashboard")} className="lp-btn-primary" style={{ padding: "6px 16px", fontSize: 13 }}>
              Abrir App <ArrowRight size={13} />
            </button>
          </div>
        </nav>

        {/* ── HERO ─────────────────────────────────────────────────── */}
        <section style={{ background: "var(--bg)", paddingTop: 56, minHeight: "100dvh", display: "flex", alignItems: "center" }}>
          <div style={{ maxWidth: 1100, margin: "0 auto", padding: "80px 28px" }}>

            {/* eyebrow */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}
              style={{ marginBottom: 24 }}>
              <span style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase",
                color: "var(--purple)", padding: "5px 12px",
                borderRadius: 999, border: "1px solid var(--border)",
                background: "var(--purple-light)",
              }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669", display: "inline-block", animation: "pulse-g 2s ease-in-out infinite" }} />
                Ao vivo · {(total / 1_000_000).toFixed(2)}M batalhas analisadas
              </span>
            </motion.div>

            {/* Split layout */}
            <div className="hero-grid-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 64, alignItems: "center" }}>

              {/* Text side */}
              <div className="hero-text">
                <motion.h1
                  initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .06 }}
                  style={{
                    fontSize: "clamp(2.2rem,4.5vw,3.8rem)", fontWeight: 800,
                    lineHeight: 1.06, letterSpacing: "-.04em",
                    margin: "0 0 20px", color: "var(--text-1)",
                    fontFamily: "Georgia, 'Palatino Linotype', serif",
                  }}>
                  Meta intelligence<br />
                  para{" "}
                  <span style={{ color: "var(--purple)", display: "inline-block" }}>
                    Clash Royale
                  </span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, delay: .14 }}
                  style={{ fontSize: 16, lineHeight: 1.75, color: "var(--text-2)", margin: "0 0 32px", maxWidth: 460 }}>
                  Quais cartas dominam o meta hoje? Qual a melhor resposta para o Hog Rider?
                  Esse projeto responde com dados reais — não opiniões.
                </motion.p>

                <motion.div className="hero-ctas"
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4, delay: .22 }}
                  style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <button onClick={() => nav("/dashboard")} className="lp-btn-primary">
                    Explorar o Dashboard <ArrowRight size={15} />
                  </button>
                  <a href="https://api-production-c53d.up.railway.app/docs" target="_blank" rel="noopener noreferrer" className="lp-btn-ghost">
                    <ExternalLink size={14} /> API Docs
                  </a>
                </motion.div>
              </div>

              {/* Mosaic side */}
              <div className="hero-mosaic">
                {topCards && topCards.length > 0
                  ? <CardMosaic cards={topCards} />
                  : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} style={{ height: 110, borderRadius: 14, background: "var(--surface-2)", border: "1px solid var(--border)", animation: "pulse-g 2s ease-in-out infinite", animationDelay: `${i * .1}s` }} />
                      ))}
                    </div>
                  )
                }
              </div>
            </div>
          </div>
        </section>

        {/* ── STATS STRIP ──────────────────────────────────────────── */}
        <section style={{ background: "var(--text-1)", padding: "40px 28px" }}>
          <div className="stats-grid" style={{ maxWidth: 900, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "24px 16px" }}>
            {[
              { label: "Batalhas analisadas", value: <NumberTicker to={total / 1_000_000} suffix="M" decimals={2} /> },
              { label: "Cartas rastreadas", value: <NumberTicker to={summary?.total_cards ?? 168} /> },
              { label: "Elixir médio (vitória)", value: <NumberTicker to={summary?.avg_elixir_winner ?? 3.74} decimals={2} /> },
              { label: "Janela de dados", value: <span style={{ fontVariantNumeric: "tabular-nums" }}>30 dias</span> },
            ].map(({ label, value }) => (
              <div key={label} style={{ textAlign: "center" }}>
                <p style={{ fontSize: "clamp(1.6rem,2.8vw,2.4rem)", fontWeight: 800, margin: 0, color: "#fff", letterSpacing: "-.025em" }}>
                  {value}
                </p>
                <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 6, letterSpacing: ".04em", textTransform: "uppercase" }}>
                  {label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── MARQUEE ──────────────────────────────────────────────── */}
        {allCards && allCards.length > 0 && (
          <section className="lp-section-alt" style={{ padding: "20px 0 14px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <MarqueeStrip cards={row1} />
              <MarqueeStrip cards={row2.length > 0 ? row2 : row1} reverse />
            </div>
          </section>
        )}

        {/* ── O QUE É CR ───────────────────────────────────────────── */}
        <section className="lp-section-white" style={{ padding: "96px 28px" }}>
          <div style={{ maxWidth: 1020, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Shield size={13} style={{ color: "var(--purple)" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--purple)" }}>
                  Contexto do jogo
                </span>
              </div>
              <h2 style={{ fontSize: "clamp(1.7rem,3vw,2.6rem)", fontWeight: 800, letterSpacing: "-.03em", margin: "0 0 48px", color: "var(--text-1)", fontFamily: "Georgia, 'Palatino Linotype', serif" }}>
                O que é Clash Royale?
              </h2>
            </Reveal>

            <div className="cr-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 56, alignItems: "start" }}>
              <Reveal delay={.05}>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, fontSize: 15, color: "var(--text-2)", lineHeight: 1.82 }}>
                  <p><strong style={{ color: "var(--text-1)", fontWeight: 700 }}>Clash Royale</strong> é um jogo mobile de estratégia em tempo real da Supercell com mais de <strong style={{ color: "var(--text-1)" }}>100 milhões de jogadores</strong>. É um dos games mobile mais competitivos do mundo.</p>
                  <p>Cada partida dura <strong style={{ color: "var(--text-1)" }}>3 minutos</strong>. Dois jogadores montam um deck com <strong style={{ color: "var(--text-1)" }}>8 cartas</strong> de 168 disponíveis e tentam destruir a torre do adversário.</p>
                  <p>Cada carta custa <strong style={{ color: "var(--purple)", fontWeight: 600 }}>elixir</strong> — um recurso que regenera automaticamente. Gastar na hora certa e antecipar o deck adversário é o que define o jogo.</p>
                  <p>Com 168 cartas e combinações quase infinitas, analisar o "meta" é um problema genuíno de <strong style={{ color: "var(--text-1)" }}>Data Science</strong>. É isso que esse projeto resolve.</p>
                </div>
              </Reveal>

              {/* Live top cards table */}
              <Reveal delay={.12}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669", display: "inline-block", animation: "pulse-g 2s ease-in-out infinite" }} />
                    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--text-3)" }}>
                      Top cartas por win rate — ao vivo
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {(topCards ?? []).map((card, i) => (
                      <div key={card.card_id}
                        style={{
                          display: "flex", alignItems: "center", gap: 12, padding: "10px 14px",
                          borderRadius: 11, border: "1px solid var(--border)", background: "var(--surface)",
                          transition: "border-color .15s, background .15s",
                        }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border-hi)"; (e.currentTarget as HTMLElement).style.background = "var(--surface-hover)"; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--border)"; (e.currentTarget as HTMLElement).style.background = "var(--surface)"; }}>
                        <span style={{ fontSize: 11, fontFamily: "monospace", color: "var(--text-3)", width: 14, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                        <img src={card.icon_url} alt={card.card_name} width={34} height={34}
                          style={{ filter: "drop-shadow(0 2px 5px rgba(0,0,0,.18))", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-1)" }}>{card.card_name}</span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#059669", marginLeft: 8, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                              {(card.win_rate * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div style={{ marginTop: 5, height: 3, borderRadius: 99, background: "var(--border)" }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(0, Math.min(100, (card.win_rate - .45) / .15 * 100))}%` }}
                              transition={{ duration: .8, delay: i * .06, ease: "easeOut" }}
                              style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#059669,#10b981)" }} />
                          </div>
                        </div>
                        <div style={{
                          width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                          background: ELIXIR_COLOR[card.elixir] ?? "var(--purple)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 10, fontWeight: 800, color: "#fff",
                        }}>
                          {card.elixir}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p style={{ fontSize: 11, marginTop: 10, color: "var(--text-3)" }}>
                    {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas · Wilson CI aplicado` : "carregando..."}
                  </p>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── FEATURES ─────────────────────────────────────────────── */}
        <section className="lp-section-alt" style={{ padding: "96px 28px" }}>
          <div style={{ maxWidth: 1020, margin: "0 auto" }}>
            <Reveal>
              <div style={{ marginBottom: 52 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <Database size={13} style={{ color: "var(--purple)" }} />
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--purple)" }}>Funcionalidades</span>
                </div>
                <h2 style={{ fontSize: "clamp(1.7rem,3vw,2.6rem)", fontWeight: 800, letterSpacing: "-.03em", margin: "0 0 8px", color: "var(--text-1)", fontFamily: "Georgia, 'Palatino Linotype', serif" }}>
                  O que você encontra aqui
                </h2>
                <p style={{ fontSize: 15, color: "var(--text-2)", margin: 0 }}>14 páginas de análise com dados reais</p>
              </div>
            </Reveal>

            <div className="feat-bento">
              {[
                { icon: BarChart2, c: "var(--purple)", bg: "var(--purple-light)", t: "Card Meta", d: "Win rate e popularidade das 168 cartas com Wilson CI — ranking robusto por faixa de troféus. A análise central do projeto." },
                { icon: Swords, c: "var(--blue)", bg: "var(--blue-light)", t: "Matchup Matrix", d: "Carta A vence carta B em X% das vezes. Calculado sobre milhões de batalhas reais." },
                { icon: Star, c: "var(--gold)", bg: "var(--gold-light)", t: "Tier List", d: "Classificação S/A/B/C/D por win rate. Filtre por arena ou faixa de troféus." },
                { icon: TrendingUp, c: "var(--green)", bg: "var(--green-light)", t: "Card Trending", d: "Risers e fallers — cartas que subiram ou caíram no meta nas últimas 24h." },
                { icon: Users, c: "var(--red)", bg: "var(--red-light)", t: "Perfil de Jogador", d: "Busca por #TAG: deck atual, coleção completa e arquétipo (Ciclo/Beatdown/Controle)." },
                { icon: Zap, c: "var(--purple)", bg: "var(--purple-light)", t: "Deck Recommender", d: "Dado o nível das suas cartas, qual deck jogar no meta atual? Baseado em dados." },
                { icon: Trophy, c: "var(--gold)", bg: "var(--gold-light)", t: "Path of Legends", d: "Análise do ladder competitivo — meta dos melhores jogadores do mundo." },
                { icon: Shield, c: "var(--blue)", bg: "var(--blue-light)", t: "Card Counters", d: "Melhor resposta para cada carta, calculada por win rate em confronto direto." },
                { icon: Database, c: "var(--green)", bg: "var(--green-light)", t: "15+ Hipóteses", d: "Elixir vs vitória, arquétipos, vantagem de nível, diversidade e ciclo rápido." },
              ].map(({ icon: Icon, c, bg, t, d }, i) => (
                <div key={t} className={i === 0 ? "feat-bento-hero" : ""}>
                  <Reveal delay={i * .04}>
                    <div className="feat-card" style={i === 0 ? { display: "flex", flexDirection: "row", gap: 20, alignItems: "flex-start" } : {}}>
                      <div style={{
                        width: i === 0 ? 48 : 36, height: i === 0 ? 48 : 36,
                        borderRadius: i === 0 ? 14 : 10,
                        background: bg, display: "flex", alignItems: "center", justifyContent: "center",
                        marginBottom: i === 0 ? 0 : 14, flexShrink: 0,
                      }}>
                        <Icon size={i === 0 ? 22 : 16} style={{ color: c }} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: i === 0 ? 15 : 14, fontWeight: 700, color: "var(--text-1)", margin: "0 0 6px" }}>{t}</h3>
                        <p style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.65, margin: 0 }}>{d}</p>
                      </div>
                    </div>
                  </Reveal>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── TECH ─────────────────────────────────────────────────── */}
        <section className="lp-section-white" style={{ padding: "96px 28px" }}>
          <div style={{ maxWidth: 900, margin: "0 auto" }}>
            <Reveal>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <Zap size={13} style={{ color: "var(--purple)" }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--purple)" }}>Engenharia</span>
              </div>
              <h2 style={{ fontSize: "clamp(1.7rem,3vw,2.6rem)", fontWeight: 800, letterSpacing: "-.03em", margin: "0 0 8px", color: "var(--text-1)", fontFamily: "Georgia, 'Palatino Linotype', serif" }}>
                Construído de ponta a ponta
              </h2>
              <p style={{ fontSize: 15, color: "var(--text-2)", margin: "0 0 48px" }}>
                Backend, frontend, pipeline e infra — por uma pessoa só.
              </p>
            </Reveal>

            <div className="tech-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
              {/* Pipeline */}
              <Reveal delay={.05}>
                <div style={{ border: "1px solid var(--border)", borderRadius: 16, overflow: "hidden" }}>
                  <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", background: "var(--surface-2)" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-2)", fontFamily: "monospace" }}>pipeline.py</span>
                  </div>
                  <div style={{ padding: "8px 0" }}>
                    {[
                      { dot: "#f59e0b", label: "Supercell API", detail: "dados oficiais de batalhas" },
                      { dot: "var(--purple)", label: "Crawler BFS", detail: "grafo social de jogadores" },
                      { dot: "#38bdf8", label: "PostgreSQL", detail: "3.26M+ batalhas indexadas" },
                      { dot: "#34d399", label: "FastAPI", detail: "30+ endpoints REST" },
                      { dot: "#fb923c", label: "React + TanStack", detail: "SPA com cache inteligente" },
                      { dot: "var(--purple)", label: "Vercel", detail: "deploy via push no GitHub" },
                    ].map(({ dot, label, detail }, i, arr) => (
                      <div key={label} className="tech-row" style={{ padding: "12px 20px", margin: 0 }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 3, flexShrink: 0 }}>
                          <div style={{ width: 8, height: 8, borderRadius: "50%", background: dot, flexShrink: 0 }} />
                          {i < arr.length - 1 && <div style={{ width: 1, height: 18, background: "var(--border)", marginTop: 3 }} />}
                        </div>
                        <div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-1)" }}>{label}</span>
                          <span style={{ fontSize: 13, color: "var(--text-3)", marginLeft: 6 }}>→ {detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Reveal>

              {/* Tech highlights */}
              <Reveal delay={.1}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { icon: BarChart2, c: "var(--purple)", t: "Wilson CI", d: "Ranking estatístico robusto — corrige viés de amostras pequenas e grandes." },
                    { icon: Database, c: "var(--blue)", t: "SQL puro", d: "Window functions, CTEs e particionamento — sem pandas em produção." },
                    { icon: Zap, c: "var(--gold)", t: "Cache no startup", d: "Queries pré-computadas, refresh automático a cada 2h para latência < 50ms." },
                    { icon: CircleDollarSign, c: "var(--green)", t: "~$5/mês de infra", d: "Railway Pro + Vercel Free. Infra completa dentro dos limites do plano gratuito." },
                  ].map(({ icon: Icon, c, t, d }) => (
                    <div key={t} className="feat-card" style={{ padding: "16px 18px" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                        <div style={{ width: 32, height: 32, borderRadius: 9, background: "var(--surface-2)", border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          <Icon size={15} style={{ color: c }} />
                        </div>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--text-1)", margin: "0 0 3px" }}>{t}</p>
                          <p style={{ fontSize: 12, color: "var(--text-2)", margin: 0, lineHeight: 1.55 }}>{d}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── AUTHOR + CTA ─────────────────────────────────────────── */}
        <section style={{ background: "var(--text-1)", padding: "96px 28px" }}>
          <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center" }}>
            <Reveal>
              <div style={{
                width: 64, height: 64, borderRadius: 20,
                background: "var(--purple)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, fontWeight: 800, color: "#fff", margin: "0 auto 20px",
                letterSpacing: "-.01em",
              }}>GJ</div>

              <h2 style={{ fontSize: "clamp(1.5rem,2.5vw,2.2rem)", fontWeight: 800, letterSpacing: "-.03em", margin: "0 0 12px", color: "#fff", fontFamily: "Georgia, 'Palatino Linotype', serif" }}>
                Gleidison Jr
              </h2>
              <p style={{ fontSize: 15, lineHeight: 1.8, color: "rgba(255,255,255,0.52)", margin: "0 auto 32px", maxWidth: 440 }}>
                Desenvolvedor apaixonado por Data Science e engenharia de software.
                Royale Analytics foi construído do zero para demonstrar habilidades em
                pipeline de dados, APIs RESTful e visualização — com um problema real.
              </p>

              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginBottom: 48 }}>
                {[
                  { href: "https://www.linkedin.com/in/gleidisonjr/", bg: "#0a66c2", icon: <IconLinkedin size={15} />, label: "LinkedIn" },
                  { href: "https://github.com/Gleidisonjr", bg: "rgba(255,255,255,0.1)", icon: <IconGithub size={15} />, label: "GitHub" },
                  { href: "https://github.com/Gleidisonjr/royale-analytics", bg: "rgba(255,255,255,0.1)", icon: <ExternalLink size={14} />, label: "Código-fonte" },
                ].map(({ href, bg, icon, label }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 20px", borderRadius: 10, background: bg, color: "#fff", fontSize: 13, fontWeight: 600, textDecoration: "none", border: "1px solid rgba(255,255,255,0.12)", transition: "opacity .15s" }}
                    onMouseEnter={e => (e.currentTarget.style.opacity = ".75")}
                    onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
                    {icon} {label}
                  </a>
                ))}
              </div>

              {/* CTA final */}
              <div style={{ paddingTop: 40, borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                <h3 style={{ fontSize: "clamp(1.2rem,2vw,1.7rem)", fontWeight: 800, letterSpacing: "-.02em", margin: "0 0 8px", color: "#fff" }}>
                  Pronto para explorar os dados?
                </h3>
                <p style={{ fontSize: 14, color: "rgba(255,255,255,0.45)", margin: "0 0 24px" }}>
                  {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais.` : "3.26M+ batalhas reais."} Sem conta. Sem cadastro.
                </p>
                <button onClick={() => nav("/dashboard")}
                  style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 28px", borderRadius: 12, background: "#fff", color: "var(--text-1)", fontSize: 15, fontWeight: 700, border: "none", cursor: "pointer", transition: "opacity .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.opacity = ".88")}
                  onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
                  Abrir o Dashboard <ArrowRight size={16} />
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── FOOTER ───────────────────────────────────────────────── */}
        <footer style={{ background: "var(--bg)", padding: "16px 28px", borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--text-3)" }}>
            Royale Analytics · Not affiliated with Supercell
          </span>
          <div style={{ display: "flex", gap: 16 }}>
            {[
              { href: "https://github.com/Gleidisonjr/royale-analytics", label: "Código-fonte" },
              { href: "https://api-production-c53d.up.railway.app/docs", label: "API Docs" },
            ].map(({ href, label }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: 12, color: "var(--text-3)", textDecoration: "none", transition: "color .15s" }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--text-1)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--text-3)")}>
                {label}
              </a>
            ))}
          </div>
        </footer>
      </div>
    </>
  );
}
