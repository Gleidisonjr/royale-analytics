import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView, animate } from "framer-motion";
import {
  ArrowRight, ExternalLink, Moon, Sun, Swords,
  Database, TrendingUp, Users, Zap, Shield,
  Star, Trophy, BarChart2, CircleDollarSign,
} from "lucide-react";
import { metaApi } from "../lib/api";
import type { CardStat } from "../lib/api";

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

function Reveal({ children, delay = 0, y = 28 }: { children: React.ReactNode; delay?: number; y?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-50px" });
  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: .65, ease: [0.16, 1, 0.3, 1], delay }}>
      {children}
    </motion.div>
  );
}

function CardMosaic({ cards }: { cards: CardStat[] }) {
  const shown = cards.slice(0, 6);
  const rots = [-1.5, 1.0, -0.8, 1.3, -0.6, 1.5];
  const [hovered, setHovered] = useState<number | null>(null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
      {shown.map((card, i) => (
        <motion.div
          key={card.card_id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .5, delay: .1 + i * .07 }}
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(null)}
          style={{
            background: "#fff",
            border: "1px solid #EAEAEA",
            borderRadius: 12,
            padding: "16px 12px 12px",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
            transform: hovered === i ? "rotate(0deg) translateY(-4px) scale(1.04)" : `rotate(${rots[i]}deg)`,
            transition: "transform .25s ease, box-shadow .25s ease",
            boxShadow: hovered === i ? "0 8px 24px rgba(0,0,0,.1)" : "0 1px 4px rgba(0,0,0,.04)",
            cursor: "default",
          }}>
          <img src={card.icon_url} alt={card.card_name} width={52} height={52}
            style={{ filter: "drop-shadow(0 3px 8px rgba(0,0,0,.18))", flexShrink: 0 }} />
          <div style={{ textAlign: "center" }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: "#111", margin: 0, lineHeight: 1.2 }}>
              {card.card_name}
            </p>
            <p style={{ fontSize: 12, fontWeight: 700, color: "#059669", margin: "4px 0 0", fontVariantNumeric: "tabular-nums", fontFamily: "ui-monospace,'SF Mono',Menlo,monospace" }}>
              {(card.win_rate * 100).toFixed(1)}%
            </p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function MarqueeStrip({ cards, reverse = false }: { cards: CardStat[]; reverse?: boolean }) {
  const items = [...cards, ...cards, ...cards];
  return (
    <div className="mq-row" style={{ overflow: "hidden", WebkitMaskImage: "linear-gradient(to right,transparent,black 8%,black 92%,transparent)" }}>
      <div style={{
        display: "flex", gap: 6, width: "max-content",
        animation: `${reverse ? "mq-r" : "mq-l"} 40s linear infinite`,
      }}>
        {items.map((c, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "center", gap: 7,
            padding: "6px 12px 6px 8px",
            borderRadius: 8, border: "1px solid var(--lp-border)",
            background: "var(--lp-white)", flexShrink: 0,
            fontSize: 12, fontWeight: 500, color: "var(--lp-muted)",
          }}>
            <img src={c.icon_url} alt="" width={22} height={22}
              style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.12))" }} draggable={false} />
            {c.card_name}
          </div>
        ))}
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: BarChart2,  c: "#2563EB", bg: "#EFF6FF", t: "Card Meta",        d: "Win rate e popularidade das 168 cartas com Wilson CI. Ranking robusto por faixa de troféus." },
  { icon: Swords,     c: "#0891B2", bg: "#ECFEFF", t: "Matchup Matrix",   d: "Carta A vence carta B em X% das vezes. Calculado sobre milhões de batalhas reais." },
  { icon: Star,       c: "#D97706", bg: "#FFFBEB", t: "Tier List",         d: "Classificação S/A/B/C/D por win rate. Filtre por arena ou faixa de troféus." },
  { icon: TrendingUp, c: "#059669", bg: "#ECFDF5", t: "Card Trending",     d: "Risers e fallers: cartas que subiram ou caíram no meta nas últimas 24h." },
  { icon: Users,      c: "#DC2626", bg: "#FEF2F2", t: "Perfil de Jogador", d: "Busca por #TAG: deck atual, coleção e arquétipo (Ciclo/Beatdown/Controle)." },
  { icon: Zap,        c: "#7C3AED", bg: "#F5F3FF", t: "Deck Recommender",  d: "Dado o nível das suas cartas, qual deck jogar no meta atual? Baseado em dados." },
  { icon: Trophy,     c: "#D97706", bg: "#FFFBEB", t: "Path of Legends",   d: "Análise do ladder competitivo. Meta dos melhores jogadores do mundo." },
  { icon: Shield,     c: "#DC2626", bg: "#FEF2F2", t: "Card Counters",     d: "Melhor resposta para cada carta, calculada por win rate em confronto direto." },
  { icon: Database,   c: "#059669", bg: "#ECFDF5", t: "15 Hipóteses",      d: "Elixir vs vitória, arquétipos, vantagem de nível, diversidade e ciclo rápido." },
];

const ELIXIR_COLOR: Record<number, string> = {
  1: "#a855f7", 2: "#9333ea", 3: "#7c3aed", 4: "#6d28d9",
  5: "#5b21b6", 6: "#4c1d95", 7: "#3b0764", 8: "#2e1065",
};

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

  const navBg = scrolled
    ? dark ? "rgba(20,20,20,.96)" : "rgba(255,255,255,.96)"
    : "transparent";

  return (
    <>
      <style>{`
        /* ── Design tokens ──────────────────────────────────────────── */
        .lp {
          --lp-bone:     #F8F9FA;
          --lp-white:    #FFFFFF;
          --lp-ink:      #0F172A;
          --lp-ink2:     #334155;
          --lp-muted:    #64748B;
          --lp-border:   #E2E8F0;
          --lp-blue:     #2563EB;
          --lp-blue-hv:  #1D4ED8;
          --lp-blue-lt:  #EFF6FF;
          --lp-blue-bd:  #BFDBFE;
          --lp-mono:     ui-monospace, 'SF Mono', Menlo, monospace;
        }
        .dark .lp {
          --lp-bone:     #0F172A;
          --lp-white:    #1E293B;
          --lp-ink:      #F1F5F9;
          --lp-ink2:     #CBD5E1;
          --lp-muted:    #94A3B8;
          --lp-border:   #334155;
          --lp-blue-lt:  #1E3A5F;
          --lp-blue-bd:  #1E40AF;
        }

        /* ── Buttons ────────────────────────────────────────────────── */
        .lp-btn {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 12px 22px; border-radius: 8px;
          font-size: 14px; font-weight: 600; letter-spacing: -.01em;
          cursor: pointer; text-decoration: none; border: none;
          transition: background .15s, opacity .15s, transform .1s;
        }
        .lp-btn:active { transform: scale(.98); }
        .lp-btn-primary { background: var(--lp-blue); color: #fff; }
        .lp-btn-primary:hover { background: var(--lp-blue-hv); }
        .lp-btn-ghost {
          background: transparent; color: var(--lp-ink);
          border: 1px solid var(--lp-border);
        }
        .lp-btn-ghost:hover { border-color: var(--lp-ink2); background: var(--lp-bone); }

        /* ── Feature cards ──────────────────────────────────────────── */
        .lp-feat {
          background: var(--lp-white);
          border: 1px solid var(--lp-border);
          border-radius: 14px;
          overflow: hidden;
          height: 100%; box-sizing: border-box;
          transition: box-shadow .2s, border-color .2s, transform .2s;
        }
        .lp-feat:hover {
          box-shadow: 0 8px 32px rgba(0,0,0,.08);
          border-color: var(--lp-blue-bd);
          transform: translateY(-2px);
        }
        .lp-feat-visual {
          display: flex; align-items: center; justify-content: center;
          height: 80px;
        }
        .lp-bento-hero .lp-feat-visual { height: 130px; }
        .lp-feat-body { padding: 20px 22px 22px; }

        /* ── Generic card ───────────────────────────────────────────── */
        .lp-card {
          background: var(--lp-white);
          border: 1px solid var(--lp-border);
          border-radius: 12px;
          padding: 20px;
          height: 100%; box-sizing: border-box;
          transition: box-shadow .2s;
        }
        .lp-card:hover { box-shadow: 0 2px 16px rgba(0,0,0,.06); }

        /* ── Bento ──────────────────────────────────────────────────── */
        .lp-bento {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 10px;
        }
        .lp-bento-hero { grid-column: 1 / 3; grid-row: 1 / 3; }

        /* ── Eyebrow ────────────────────────────────────────────────── */
        .lp-eyebrow {
          display: flex; align-items: center; gap: 8px; margin-bottom: 16px;
        }
        .lp-badge {
          display: inline-flex; align-items: center; gap: 6px;
          padding: 4px 10px; border-radius: 99px;
          background: var(--lp-blue-lt); border: 1px solid var(--lp-blue-bd);
          font-size: 11px; font-weight: 600; color: var(--lp-blue);
          font-family: var(--lp-mono); letter-spacing: .06em;
          text-transform: uppercase;
        }
        .lp-label {
          font-size: 10px; font-weight: 700; letter-spacing: .16em;
          text-transform: uppercase; color: var(--lp-muted);
          font-family: var(--lp-mono);
        }

        /* ── Marquee ────────────────────────────────────────────────── */
        @keyframes mq-l { from{transform:translateX(0)} to{transform:translateX(-33.333%)} }
        @keyframes mq-r { from{transform:translateX(-33.333%)} to{transform:translateX(0)} }
        @keyframes pulse-g { 0%,100%{opacity:.4;transform:scale(1)} 50%{opacity:1;transform:scale(1.3)} }
        .mq-row:hover div { animation-play-state: paused }

        /* ── Pipeline ───────────────────────────────────────────────── */
        .pipe-row {
          display: flex; align-items: flex-start; gap: 16px;
          padding: 14px 0; border-bottom: 1px solid var(--lp-border);
        }
        .pipe-row:last-child { border-bottom: none; }

        /* ── Section alt ────────────────────────────────────────────── */
        .lp-section-alt { background: var(--lp-bone); }
        .lp-section-white { background: var(--lp-white); }

        /* ── Responsive ─────────────────────────────────────────────── */
        @media(max-width:900px){
          .lp-hero-grid { grid-template-columns: 1fr !important; }
          .lp-mosaic    { display: none !important; }
          .lp-hero-text { text-align: center !important; }
          .lp-hero-ctas { justify-content: center !important; }
          .lp-stats-row { grid-template-columns: repeat(2,1fr) !important; }
          .lp-bento     { grid-template-columns: repeat(2,1fr) !important; }
          .lp-bento-hero{ grid-column: span 1 !important; grid-row: span 1 !important; }
          .lp-cr-cols   { grid-template-columns: 1fr !important; }
          .lp-tech-cols { grid-template-columns: 1fr !important; }
        }
        @media(max-width:560px){
          .lp-bento     { grid-template-columns: 1fr !important; }
          .lp-stats-row { grid-template-columns: 1fr 1fr !important; }
          .lp-nav-links { display: none !important; }
        }
      `}</style>

      <div className="lp" style={{
        fontFamily: "'Inter', 'Helvetica Neue', system-ui, sans-serif",
        color: "var(--lp-ink)",
        background: "var(--lp-bone)",
      }}>

        {/* ── NAV ──────────────────────────────────────────────────── */}
        <nav style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          height: 56, padding: "0 28px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: navBg,
          borderBottom: scrolled ? "1px solid var(--lp-border)" : "1px solid transparent",
          backdropFilter: scrolled ? "blur(16px)" : "none",
          WebkitBackdropFilter: scrolled ? "blur(16px)" : "none",
          transition: "background .3s, border-color .3s",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: "var(--lp-blue)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={13} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: "-.02em" }}>
              Royale<span style={{ color: "var(--lp-blue)" }}>Analytics</span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="lp-nav-links" style={{ display: "flex", alignItems: "center", gap: 20 }}>
              {[
                { href: "https://github.com/Gleidisonjr", icon: <IconGithub size={14} />, label: "GitHub" },
                { href: "https://www.linkedin.com/in/gleidisonjr/", icon: <IconLinkedin size={14} />, label: "LinkedIn" },
              ].map(({ href, icon, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 500, color: "var(--lp-muted)", textDecoration: "none", transition: "color .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "var(--lp-ink)")}
                  onMouseLeave={e => (e.currentTarget.style.color = "var(--lp-muted)")}>
                  {icon} {label}
                </a>
              ))}
            </div>
            <button onClick={() => setDark(d => !d)}
              style={{ width: 32, height: 32, borderRadius: 7, border: "1px solid var(--lp-border)", background: "transparent", color: "var(--lp-muted)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {dark ? <Sun size={13} /> : <Moon size={13} />}
            </button>
            <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-primary" style={{ padding: "7px 16px", fontSize: 13 }}>
              Abrir App <ArrowRight size={13} />
            </button>
          </div>
        </nav>

        {/* ── HERO ─────────────────────────────────────────────────── */}
        <section className="lp-section-white" style={{ paddingTop: 56, minHeight: "100dvh", display: "flex", alignItems: "center" }}>
          <div style={{ maxWidth: 1160, margin: "0 auto", padding: "96px 28px 88px" }}>

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}
              style={{ marginBottom: 32 }}>
              <div className="lp-eyebrow">
                <span className="lp-badge">
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669", flexShrink: 0, animation: "pulse-g 2s ease-in-out infinite" }} />
                  AO VIVO
                </span>
                <span className="lp-label">{(total / 1_000_000).toFixed(2)}M batalhas analisadas</span>
              </div>
            </motion.div>

            <div className="lp-hero-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 64, alignItems: "center" }}>
              <div className="lp-hero-text">
                <motion.h1
                  initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .65, delay: .06, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    fontSize: "clamp(2.6rem,5vw,4.2rem)", fontWeight: 800,
                    lineHeight: 1.06, letterSpacing: "-.04em",
                    margin: "0 0 20px", color: "var(--lp-ink)",
                  }}>
                  O meta do<br />
                  <span style={{ color: "var(--lp-blue)" }}>Clash Royale</span>
                  <br />em tempo real.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .55, delay: .16 }}
                  style={{ fontSize: 17, lineHeight: 1.72, color: "var(--lp-muted)", margin: "0 0 36px", maxWidth: 440 }}>
                  Quais cartas dominam hoje? Qual a melhor resposta para o Hog Rider?
                  Dados reais. Sem opiniões.
                </motion.p>

                <motion.div className="lp-hero-ctas"
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .4, delay: .26 }}
                  style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-primary" style={{ fontSize: 15, padding: "13px 26px" }}>
                    Explorar o Dashboard <ArrowRight size={16} />
                  </button>
                  <a href="https://api-production-c53d.up.railway.app/docs" target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-ghost" style={{ fontSize: 15, padding: "13px 22px" }}>
                    <ExternalLink size={15} /> API Docs
                  </a>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  transition={{ duration: .5, delay: .5 }}
                  style={{ marginTop: 40, display: "flex", gap: 28 }}>
                  {[
                    { v: "168", l: "Cartas" },
                    { v: "30+", l: "Endpoints" },
                    { v: "<50ms", l: "Latência" },
                  ].map(({ v, l }) => (
                    <div key={l}>
                      <div style={{ fontSize: 20, fontWeight: 800, color: "var(--lp-ink)", letterSpacing: "-.03em", fontFamily: "var(--lp-mono)" }}>{v}</div>
                      <div style={{ fontSize: 11, color: "var(--lp-muted)", marginTop: 2, fontWeight: 500 }}>{l}</div>
                    </div>
                  ))}
                </motion.div>
              </div>

              {/* Product preview frame */}
              <div className="lp-mosaic">
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: .7, delay: .2, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    border: "1px solid var(--lp-border)",
                    borderRadius: 16,
                    overflow: "hidden",
                    boxShadow: "0 24px 80px rgba(0,0,0,.1), 0 4px 16px rgba(0,0,0,.06)",
                  }}>
                  {/* Browser chrome */}
                  <div style={{
                    background: "var(--lp-bone)", borderBottom: "1px solid var(--lp-border)",
                    padding: "10px 16px", display: "flex", alignItems: "center", gap: 6,
                  }}>
                    {["#FF5F57", "#FFBD2E", "#28CA42"].map(c => (
                      <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />
                    ))}
                    <div style={{
                      flex: 1, marginLeft: 10, height: 20, borderRadius: 5,
                      background: "var(--lp-border)",
                      display: "flex", alignItems: "center", padding: "0 10px",
                      fontSize: 10, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)",
                    }}>
                      royaleanalytics.vercel.app
                    </div>
                  </div>
                  {/* Content */}
                  <div style={{ padding: "20px 20px 16px", background: "var(--lp-white)" }}>
                    <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", textTransform: "uppercase", letterSpacing: ".1em" }}>
                        TOP WIN RATE · AO VIVO
                      </span>
                    </div>
                    {topCards && topCards.length > 0
                      ? <CardMosaic cards={topCards} />
                      : (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
                          {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} style={{ height: 110, borderRadius: 12, background: "var(--lp-bone)", border: "1px solid var(--lp-border)", opacity: .5 }} />
                          ))}
                        </div>
                      )
                    }
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </section>

        {/* ── STATS BAND ───────────────────────────────────────────── */}
        <section style={{ background: "var(--lp-ink)" }}>
          <div className="lp-stats-row" style={{ maxWidth: 1000, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)" }}>
            {[
              { label: "BATALHAS ANALISADAS", value: <NumberTicker to={total / 1_000_000} suffix="M" decimals={2} /> },
              { label: "CARTAS RASTREADAS",   value: <NumberTicker to={summary?.total_cards ?? 168} /> },
              { label: "ELIXIR MEDIO VITORIA",value: <NumberTicker to={summary?.avg_elixir_winner ?? 3.74} decimals={2} /> },
              { label: "JANELA DE DADOS",     value: <span>30D</span> },
            ].map(({ label, value }, i) => (
              <div key={label} style={{
                padding: "48px 24px",
                textAlign: "center",
                borderRight: i < 3 ? "1px solid rgba(255,255,255,.08)" : "none",
              }}>
                <p style={{
                  fontSize: "clamp(1.8rem,3vw,2.6rem)", fontWeight: 800,
                  margin: 0, color: "#fff",
                  fontFamily: "var(--lp-mono)",
                  letterSpacing: "-.03em",
                  fontVariantNumeric: "tabular-nums",
                }}>
                  {value}
                </p>
                <p style={{
                  fontSize: 9, color: "rgba(255,255,255,.35)",
                  marginTop: 10, letterSpacing: ".16em",
                  textTransform: "uppercase",
                  fontFamily: "var(--lp-mono)",
                }}>
                  {label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── MARQUEE ──────────────────────────────────────────────── */}
        {allCards && allCards.length > 0 && (
          <section className="lp-section-bone" style={{ background: "var(--lp-bone)", padding: "20px 0 16px", borderBottom: "1px solid var(--lp-border)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <MarqueeStrip cards={row1} />
              <MarqueeStrip cards={row2.length > 0 ? row2 : row1} reverse />
            </div>
          </section>
        )}

        {/* ── O QUE E CR ───────────────────────────────────────────── */}
        <section className="lp-section-white" style={{ background: "var(--lp-white)", padding: "104px 28px" }}>
          <div style={{ maxWidth: 1060, margin: "0 auto" }}>
            <Reveal>
              <div className="lp-eyebrow">
                <span className="lp-label">CONTEXTO DO JOGO</span>
              </div>
              <h2 style={{
                fontSize: "clamp(1.8rem,3vw,2.8rem)", fontWeight: 800,
                letterSpacing: "-.04em", margin: "0 0 56px",
                color: "var(--lp-ink)", lineHeight: 1.1,
              }}>
                O que e Clash Royale?
              </h2>
            </Reveal>

            <div className="lp-cr-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 64, alignItems: "start" }}>
              <Reveal delay={.05}>
                <div style={{ display: "flex", flexDirection: "column", gap: 18, fontSize: 15, color: "var(--lp-muted)", lineHeight: 1.82 }}>
                  <p><strong style={{ color: "var(--lp-ink)", fontWeight: 700 }}>Clash Royale</strong> e um jogo mobile de estrategia em tempo real da Supercell com mais de <strong style={{ color: "var(--lp-ink)" }}>100 milhoes de jogadores</strong>. Um dos games mobile mais competitivos do mundo.</p>
                  <p>Cada partida dura <strong style={{ color: "var(--lp-ink)" }}>3 minutos</strong>. Dois jogadores montam um deck com <strong style={{ color: "var(--lp-ink)" }}>8 cartas</strong> de 168 disponiveis e tentam destruir a torre do adversario.</p>
                  <p>Cada carta custa <strong style={{ color: "var(--lp-blue)", fontWeight: 600 }}>elixir</strong>, um recurso que regenera automaticamente. Gastar na hora certa e antecipar o deck adversario e o que define o jogo.</p>
                  <p>Com 168 cartas e combinacoes quase infinitas, analisar o meta e um problema genuino de <strong style={{ color: "var(--lp-ink)" }}>Data Science</strong>. E isso que esse projeto resolve.</p>
                </div>
              </Reveal>

              <Reveal delay={.12}>
                <div style={{ border: "1px solid var(--lp-border)", borderRadius: 14, overflow: "hidden" }}>
                  <div style={{ background: "var(--lp-bone)", borderBottom: "1px solid var(--lp-border)", padding: "12px 16px", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669", animation: "pulse-g 2s ease-in-out infinite", flexShrink: 0 }} />
                    <span className="lp-label">TOP CARTAS POR WIN RATE · AO VIVO</span>
                  </div>
                  <div style={{ padding: "8px 0" }}>
                    {(topCards ?? []).map((card, i) => (
                      <div key={card.card_id}
                        style={{
                          display: "flex", alignItems: "center", gap: 12, padding: "10px 16px",
                          borderBottom: i < (topCards?.length ?? 0) - 1 ? "1px solid var(--lp-border)" : "none",
                          background: "var(--lp-white)",
                          transition: "background .15s",
                        }}
                        onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "var(--lp-bone)"}
                        onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "var(--lp-white)"}>
                        <span style={{ fontSize: 10, fontFamily: "var(--lp-mono)", color: "var(--lp-muted)", width: 14, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
                        <img src={card.icon_url} alt={card.card_name} width={32} height={32}
                          style={{ filter: "drop-shadow(0 2px 5px rgba(0,0,0,.18))", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--lp-ink)" }}>{card.card_name}</span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#059669", marginLeft: 8, flexShrink: 0, fontVariantNumeric: "tabular-nums", fontFamily: "var(--lp-mono)" }}>
                              {(card.win_rate * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div style={{ marginTop: 5, height: 2, borderRadius: 99, background: "var(--lp-border)" }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(0, Math.min(100, (card.win_rate - .45) / .15 * 100))}%` }}
                              transition={{ duration: .8, delay: i * .06, ease: "easeOut" }}
                              style={{ height: "100%", borderRadius: 99, background: "#059669" }} />
                          </div>
                        </div>
                        <div style={{
                          width: 20, height: 20, borderRadius: 5, flexShrink: 0,
                          background: ELIXIR_COLOR[card.elixir] ?? "var(--lp-blue)",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 9, fontWeight: 800, color: "#fff", fontFamily: "var(--lp-mono)",
                        }}>
                          {card.elixir}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ padding: "10px 16px", background: "var(--lp-bone)", borderTop: "1px solid var(--lp-border)" }}>
                    <p style={{ fontSize: 10, margin: 0, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", letterSpacing: ".08em", textTransform: "uppercase" }}>
                      {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas · Wilson CI aplicado` : "carregando..."}
                    </p>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── FEATURES ─────────────────────────────────────────────── */}
        <section className="lp-section-alt" style={{ background: "var(--lp-bone)", padding: "104px 28px" }}>
          <div style={{ maxWidth: 1120, margin: "0 auto" }}>
            <Reveal>
              <div className="lp-eyebrow">
                <span className="lp-label">FUNCIONALIDADES</span>
              </div>
              <h2 style={{
                fontSize: "clamp(1.8rem,3vw,2.8rem)", fontWeight: 800,
                letterSpacing: "-.04em", margin: "0 0 8px",
                color: "var(--lp-ink)", lineHeight: 1.1,
              }}>
                O que voce encontra aqui
              </h2>
              <p style={{ fontSize: 15, color: "var(--lp-muted)", margin: "0 0 48px" }}>
                14 paginas de analise. Dados reais. Sem paywall.
              </p>
            </Reveal>

            <div className="lp-bento">
              {FEATURES.map(({ icon: Icon, c, bg, t, d }, i) => (
                <div key={t} className={i === 0 ? "lp-bento-hero" : ""}>
                  <Reveal delay={i * .04}>
                    <div className="lp-feat">
                      <div className="lp-feat-visual" style={{ background: bg }}>
                        <Icon size={i === 0 ? 36 : 26} style={{ color: c }} strokeWidth={1.8} />
                      </div>
                      <div className="lp-feat-body">
                        <h3 style={{ fontSize: i === 0 ? 17 : 14, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 8px", letterSpacing: "-.01em" }}>
                          {t}
                        </h3>
                        <p style={{ fontSize: 13, color: "var(--lp-muted)", lineHeight: 1.7, margin: 0 }}>{d}</p>
                        {i === 0 && (
                          <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-primary"
                            style={{ marginTop: 28, fontSize: 13, padding: "10px 20px" }}>
                            Ver analise <ArrowRight size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </Reveal>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── TECH ─────────────────────────────────────────────────── */}
        <section className="lp-section-white" style={{ background: "var(--lp-white)", padding: "104px 28px" }}>
          <div style={{ maxWidth: 960, margin: "0 auto" }}>
            <Reveal>
              <div className="lp-eyebrow">
                <span className="lp-label">ENGENHARIA</span>
              </div>
              <h2 style={{
                fontSize: "clamp(1.8rem,3vw,2.8rem)", fontWeight: 800,
                letterSpacing: "-.04em", margin: "0 0 8px",
                color: "var(--lp-ink)", lineHeight: 1.1,
              }}>
                Construido de ponta a ponta
              </h2>
              <p style={{ fontSize: 15, color: "var(--lp-muted)", margin: "0 0 56px" }}>
                Backend, frontend, pipeline e infra por uma pessoa.
              </p>
            </Reveal>

            <div className="lp-tech-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48 }}>
              <Reveal delay={.05}>
                <div style={{ border: "1px solid var(--lp-border)", borderRadius: 14, overflow: "hidden" }}>
                  <div style={{ padding: "13px 20px", borderBottom: "1px solid var(--lp-border)", background: "var(--lp-bone)", display: "flex", alignItems: "center", gap: 8 }}>
                    {["#FF5F57","#FFBD2E","#28CA42"].map(c => (
                      <div key={c} style={{ width: 9, height: 9, borderRadius: "50%", background: c }} />
                    ))}
                    <span style={{ fontSize: 11, fontWeight: 600, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", letterSpacing: ".06em", marginLeft: 4 }}>
                      pipeline.py
                    </span>
                  </div>
                  <div style={{ padding: "8px 0" }}>
                    {[
                      { dot: "#F59E0B", label: "Supercell API",     detail: "dados oficiais de batalhas" },
                      { dot: "#7C3AED", label: "Crawler BFS",       detail: "grafo social de jogadores" },
                      { dot: "#0EA5E9", label: "PostgreSQL",         detail: "3.26M+ batalhas indexadas" },
                      { dot: "#10B981", label: "FastAPI",            detail: "30+ endpoints REST" },
                      { dot: "#F97316", label: "React + TanStack",   detail: "SPA com cache inteligente" },
                      { dot: "#2563EB", label: "Vercel",             detail: "deploy via push no GitHub" },
                    ].map(({ dot, label, detail }, i, arr) => (
                      <div key={label} className="pipe-row" style={{ padding: "12px 20px", margin: 0 }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 3, flexShrink: 0 }}>
                          <div style={{ width: 7, height: 7, borderRadius: "50%", background: dot }} />
                          {i < arr.length - 1 && <div style={{ width: 1, height: 18, background: "var(--lp-border)", marginTop: 3 }} />}
                        </div>
                        <div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--lp-ink)" }}>{label}</span>
                          <span style={{ fontSize: 13, color: "var(--lp-muted)", marginLeft: 8 }}>{detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Reveal>

              <Reveal delay={.1}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { icon: BarChart2,        c: "#2563EB", bg: "#EFF6FF", t: "Wilson CI",         d: "Ranking estatistico robusto: corrige vies de amostras pequenas e grandes." },
                    { icon: Database,         c: "#0891B2", bg: "#ECFEFF", t: "SQL puro",           d: "Window functions, CTEs e particionamento. Sem pandas em producao." },
                    { icon: Zap,              c: "#D97706", bg: "#FFFBEB", t: "Cache no startup",   d: "Queries pre-computadas com refresh automatico a cada 2h. Latencia abaixo de 50ms." },
                    { icon: CircleDollarSign, c: "#059669", bg: "#ECFDF5", t: "Aprox. R$25/mes",   d: "Railway Pro + Vercel Free. Infra completa dentro dos limites do plano." },
                  ].map(({ icon: Icon, c, bg, t, d }) => (
                    <div key={t} className="lp-card" style={{ padding: "18px 20px" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                        <div style={{ width: 34, height: 34, borderRadius: 9, background: bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, border: `1px solid ${bg}` }}>
                          <Icon size={16} style={{ color: c }} strokeWidth={1.8} />
                        </div>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 3px" }}>{t}</p>
                          <p style={{ fontSize: 12, color: "var(--lp-muted)", margin: 0, lineHeight: 1.6 }}>{d}</p>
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
        <section style={{ background: "var(--lp-ink)", padding: "104px 28px" }}>
          <div style={{ maxWidth: 620, margin: "0 auto", textAlign: "center" }}>
            <Reveal>
              <div style={{
                width: 60, height: 60, borderRadius: 16,
                background: "var(--lp-blue)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 18, fontWeight: 800, color: "#fff",
                margin: "0 auto 24px", letterSpacing: "-.02em",
              }}>GJ</div>

              <h2 style={{
                fontSize: "clamp(1.6rem,2.6vw,2.2rem)", fontWeight: 800,
                letterSpacing: "-.04em", margin: "0 0 12px", color: "#fff",
              }}>
                Gleidison Jr
              </h2>
              <p style={{ fontSize: 15, lineHeight: 1.8, color: "rgba(255,255,255,.5)", margin: "0 auto 36px", maxWidth: 440 }}>
                Desenvolvedor apaixonado por Data Science e engenharia de software.
                Royale Analytics foi construido do zero para demonstrar habilidades em
                pipeline de dados, APIs RESTful e visualizacao.
              </p>

              <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 52 }}>
                {[
                  { href: "https://www.linkedin.com/in/gleidisonjr/", bg: "#0A66C2", icon: <IconLinkedin size={14} />, label: "LinkedIn" },
                  { href: "https://github.com/Gleidisonjr", bg: "rgba(255,255,255,.1)", icon: <IconGithub size={14} />, label: "GitHub" },
                  { href: "https://github.com/Gleidisonjr/royale-analytics", bg: "rgba(255,255,255,.1)", icon: <ExternalLink size={13} />, label: "Codigo-fonte" },
                ].map(({ href, bg, icon, label }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                    style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 8, background: bg, color: "#fff", fontSize: 13, fontWeight: 600, textDecoration: "none", border: "1px solid rgba(255,255,255,.1)", transition: "opacity .15s" }}
                    onMouseEnter={e => (e.currentTarget.style.opacity = ".7")}
                    onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
                    {icon} {label}
                  </a>
                ))}
              </div>

              <div style={{ paddingTop: 44, borderTop: "1px solid rgba(255,255,255,.1)" }}>
                <h3 style={{
                  fontSize: "clamp(1.3rem,2vw,1.8rem)", fontWeight: 800,
                  letterSpacing: "-.03em", margin: "0 0 10px", color: "#fff",
                }}>
                  Pronto para explorar os dados?
                </h3>
                <p style={{ fontSize: 10, color: "rgba(255,255,255,.35)", margin: "0 0 28px", fontFamily: "var(--lp-mono)", letterSpacing: ".14em", textTransform: "uppercase" }}>
                  {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais` : "3.26M+ batalhas reais"} · Sem conta · Sem cadastro
                </p>
                <button onClick={() => nav("/dashboard")}
                  className="lp-btn lp-btn-primary"
                  style={{ fontSize: 16, padding: "14px 32px" }}
                  onMouseEnter={e => (e.currentTarget.style.opacity = ".88")}
                  onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
                  Abrir o Dashboard <ArrowRight size={17} />
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── FOOTER ───────────────────────────────────────────────── */}
        <footer style={{
          background: "var(--lp-bone)", padding: "18px 28px",
          borderTop: "1px solid var(--lp-border)",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap", gap: 8,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 20, height: 20, borderRadius: 5, background: "var(--lp-blue)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={10} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontSize: 11, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", letterSpacing: ".08em", textTransform: "uppercase" }}>
              Royale Analytics · Not affiliated with Supercell
            </span>
          </div>
          <div style={{ display: "flex", gap: 18 }}>
            {[
              { href: "https://github.com/Gleidisonjr/royale-analytics", label: "Codigo-fonte" },
              { href: "https://api-production-c53d.up.railway.app/docs", label: "API Docs" },
            ].map(({ href, label }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: 11, color: "var(--lp-muted)", textDecoration: "none", transition: "color .15s" }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--lp-ink)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--lp-muted)")}>
                {label}
              </a>
            ))}
          </div>
        </footer>
      </div>
    </>
  );
}
