import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, useInView, animate } from "framer-motion";
import {
  ArrowRight, ExternalLink, Swords,
  Database, TrendingUp, Zap, BarChart2, CircleDollarSign,
  TrendingDown, CheckCircle2, Moon, Sun,
} from "lucide-react";
import { metaApi } from "../lib/api";
import type { CardStat } from "../lib/api";

/* ── Icons ──────────────────────────────────────────────────────────── */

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

/* ── Helpers ────────────────────────────────────────────────────────── */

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

function Reveal({ children, delay = 0, y = 24 }: { children: React.ReactNode; delay?: number; y?: number }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-50px" });
  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: .6, ease: [0.16, 1, 0.3, 1], delay }}>
      {children}
    </motion.div>
  );
}

function getTier(wr: number): { tier: string; color: string; bg: string } {
  if (wr >= .57)  return { tier: "S", color: "#a78bfa", bg: "rgba(167,139,250,0.12)" };
  if (wr >= .545) return { tier: "A", color: "#34d399", bg: "rgba(52,211,153,0.12)" };
  if (wr >= .515) return { tier: "B", color: "#60a5fa", bg: "rgba(96,165,250,0.12)" };
  if (wr >= .49)  return { tier: "C", color: "#fbbf24", bg: "rgba(251,191,36,0.12)" };
  return { tier: "D", color: "#f87171", bg: "rgba(248,113,113,0.12)" };
}

const ELIXIR_COLOR: Record<number, string> = {
  1: "#a855f7", 2: "#9333ea", 3: "#7c3aed", 4: "#6d28d9",
  5: "#5b21b6", 6: "#4c1d95", 7: "#3b0764", 8: "#2e1065",
};

function MarqueeStrip({ cards, reverse = false }: { cards: CardStat[]; reverse?: boolean }) {
  const items = [...cards, ...cards, ...cards];
  return (
    <div className="mq-row" style={{ overflow: "hidden", WebkitMaskImage: "linear-gradient(to right,transparent,black 8%,black 92%,transparent)" }}>
      <div style={{ display: "flex", gap: 6, width: "max-content", animation: `${reverse ? "mq-r" : "mq-l"} 40s linear infinite` }}>
        {items.map((c, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "center", gap: 7,
            padding: "5px 12px 5px 8px", borderRadius: 8,
            border: "1px solid rgba(255,255,255,0.08)",
            background: "rgba(255,255,255,0.05)",
            flexShrink: 0, fontSize: 12, fontWeight: 500,
            color: "rgba(248,250,252,0.65)",
          }}>
            <img src={c.icon_url} alt="" width={20} height={20}
              style={{ filter: "drop-shadow(0 1px 4px rgba(0,0,0,.4))" }} draggable={false} />
            {c.card_name}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Mini mockups ────────────────────────────────────────────────── */

function MockupCardMeta({ cards }: { cards: CardStat[] }) {
  const top = cards.slice(0, 4);
  return (
    <div style={{ width: "100%", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 7 }}>
      {top.map((c, i) => (
        <div key={c.card_id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 9, color: "#94A3B8", fontFamily: "monospace", width: 10 }}>{i + 1}</span>
          <img src={c.icon_url} width={18} height={18} style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.15))" }} />
          <div style={{ flex: 1, height: 4, borderRadius: 99, background: "#E2E8F0" }}>
            <div style={{ height: "100%", width: `${Math.max(20, (c.win_rate - .45) / .15 * 100)}%`, borderRadius: 99, background: "linear-gradient(90deg,#7c3aed,#a855f7)" }} />
          </div>
          <span style={{ fontSize: 9, fontWeight: 700, color: "#7c3aed", fontFamily: "monospace", flexShrink: 0 }}>
            {(c.win_rate * 100).toFixed(1)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function MockupMatrix() {
  const vals = [[62, 55, 48], [44, 58, 61], [52, 39, 57]];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 3, padding: "16px 20px" }}>
      {vals.flat().map((v, i) => (
        <div key={i} style={{
          height: 28, borderRadius: 5, display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 9, fontWeight: 700, fontFamily: "monospace",
          background: v > 56 ? "rgba(52,211,153,0.15)" : v > 50 ? "rgba(251,191,36,0.15)" : "rgba(248,113,113,0.15)",
          color: v > 56 ? "#34d399" : v > 50 ? "#fbbf24" : "#f87171",
        }}>{v}%</div>
      ))}
    </div>
  );
}

function MockupTierList() {
  const tiers = [
    { t: "S", c: "#a78bfa", bg: "rgba(167,139,250,0.15)", dots: 3 },
    { t: "A", c: "#34d399", bg: "rgba(52,211,153,0.15)", dots: 4 },
    { t: "B", c: "#60a5fa", bg: "rgba(96,165,250,0.15)", dots: 5 },
    { t: "C", c: "#fbbf24", bg: "rgba(251,191,36,0.15)", dots: 3 },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5, padding: "12px 16px" }}>
      {tiers.map(({ t, c, bg, dots }) => (
        <div key={t} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 20, height: 20, borderRadius: 5, background: bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 800, color: c, flexShrink: 0 }}>{t}</div>
          <div style={{ display: "flex", gap: 3 }}>
            {Array.from({ length: dots }).map((_, i) => (
              <div key={i} style={{ width: 16, height: 16, borderRadius: "50%", background: bg, border: `1.5px solid ${c}44` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function MockupTrending({ cards }: { cards: CardStat[] }) {
  const sorted = [...cards].sort((a, b) => b.win_rate - a.win_rate);
  const risers = sorted.slice(0, 2);
  const fallers = sorted.slice(-2);
  return (
    <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 5 }}>
      {risers.map((c, i) => (
        <div key={c.card_id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <TrendingUp size={10} style={{ color: "#34d399", flexShrink: 0 }} />
          <img src={c.icon_url} width={14} height={14} />
          <span style={{ fontSize: 9, fontWeight: 600, color: "#0F172A", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.card_name}</span>
          <span style={{ fontSize: 9, fontWeight: 700, color: "#34d399", fontFamily: "monospace", flexShrink: 0 }}>{["+2.1%","+1.7%"][i] ?? "+1.0%"}</span>
        </div>
      ))}
      {fallers.map((c, i) => (
        <div key={c.card_id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <TrendingDown size={10} style={{ color: "#f87171", flexShrink: 0 }} />
          <img src={c.icon_url} width={14} height={14} />
          <span style={{ fontSize: 9, fontWeight: 600, color: "#0F172A", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.card_name}</span>
          <span style={{ fontSize: 9, fontWeight: 700, color: "#f87171", fontFamily: "monospace", flexShrink: 0 }}>{["-1.4%","-1.1%"][i] ?? "-0.8%"}</span>
        </div>
      ))}
    </div>
  );
}

/* ── LandingPage ────────────────────────────────────────────────────── */

export function LandingPage() {
  const nav = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  const [scrolled, setScrolled] = useState(false);
  const [tierFilter, setTierFilter] = useState<"Todos" | "S" | "A" | "B" | "C" | "D">("Todos");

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
  const { data: allCards } = useQuery({ queryKey: ["cards-all"], queryFn: () => metaApi.cards({ limit: 50, sort_by: "win_rate" }), staleTime: 10 * 60 * 1000 });
  const { data: popularCards } = useQuery({ queryKey: ["cards-pop"], queryFn: () => metaApi.cards({ limit: 25, sort_by: "games_played" }), staleTime: 10 * 60 * 1000 });

  const total = summary?.total_battles ?? 3_261_000;
  const topCards = allCards?.slice(0, 7) ?? [];
  const row1 = popularCards?.slice(0, 13) ?? [];
  const row2 = popularCards?.slice(12, 25) ?? [];

  const filteredCards = (allCards ?? []).filter(c => {
    if (tierFilter === "Todos") return true;
    return getTier(c.win_rate).tier === tierFilter;
  });

  const PAGES = [
    {
      title: "Card Meta",
      label: "Ranking · Win Rate",
      desc: "168 cartas rankeadas por win rate real com Wilson CI.",
      accentColor: "#a78bfa", lightBg: "rgba(167,139,250,0.08)",
      route: "/dashboard",
      mockup: <MockupCardMeta cards={topCards} />,
    },
    {
      title: "Matchup Matrix",
      label: "Confrontos Diretos",
      desc: "Carta A vence carta B em X% dos confrontos. Calculado sobre milhoes de batalhas reais.",
      accentColor: "#38bdf8", lightBg: "rgba(56,189,248,0.08)",
      route: "/matchups",
      mockup: <MockupMatrix />,
    },
    {
      title: "Tier List",
      label: "Classificacao · S A B C D",
      desc: "Sem achismo. Classificacao por win rate real. Filtre por arena.",
      accentColor: "#fbbf24", lightBg: "rgba(251,191,36,0.08)",
      route: "/tier-list",
      mockup: <MockupTierList />,
    },
    {
      title: "Card Trending",
      label: "Risers e Fallers",
      desc: "Quais cartas estao subindo ou caindo no meta agora.",
      accentColor: "#34d399", lightBg: "rgba(52,211,153,0.08)",
      route: "/trending",
      mockup: <MockupTrending cards={topCards} />,
    },
  ];

  return (
    <>
      <style>{`
        /* ── tokens ─────────────────────────────────────────────── */
        .lp {
          --lp-bg:      var(--bg);
          --lp-alt:     var(--surface-2);
          --lp-ink:     var(--text-1);
          --lp-ink2:    var(--text-2);
          --lp-muted:   var(--text-3);
          --lp-border:  var(--border);
          --lp-white:   var(--surface);
          --lp-purple:  #7c3aed;
          --lp-mono:    ui-monospace,'SF Mono',Menlo,monospace;
          --lp-grad:    linear-gradient(135deg, #7c3aed, #6d28d9);
          --lp-glow:    0 4px 24px rgba(124,58,237,0.45), 0 1px 4px rgba(0,0,0,0.2);
        }

        /* ── buttons ─────────────────────────────────────────────── */
        .lp-btn {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 12px 24px; border-radius: 10px;
          font-size: 15px; font-weight: 600; cursor: pointer;
          text-decoration: none; border: none; transition: all .2s;
        }
        .lp-btn:active { transform: scale(.97); }

        .lp-btn-gradient {
          background: linear-gradient(135deg, #7c3aed, #6d28d9);
          color: #fff;
          box-shadow: 0 4px 20px rgba(124,58,237,0.45), 0 1px 4px rgba(0,0,0,0.15);
        }
        .lp-btn-gradient:hover {
          box-shadow: 0 8px 32px rgba(124,58,237,0.55), 0 2px 8px rgba(0,0,0,0.2);
          transform: translateY(-1px);
        }

        .lp-btn-glass {
          background: rgba(255,255,255,0.08);
          color: rgba(248,250,252,0.9);
          border: 1px solid rgba(255,255,255,0.15) !important;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
        }
        .lp-btn-glass:hover {
          background: rgba(255,255,255,0.13);
          border-color: rgba(255,255,255,0.25) !important;
        }

        .lp-btn-outline {
          background: transparent; color: var(--lp-ink);
          border: 1.5px solid var(--lp-border);
        }
        .lp-btn-outline:hover {
          border-color: var(--lp-purple);
          color: var(--lp-purple);
          background: rgba(124,58,237,0.04);
        }

        /* ── page cards ──────────────────────────────────────────── */
        .lp-page-card {
          border: 1px solid var(--lp-border);
          border-radius: 16px; overflow: hidden;
          background: var(--lp-white);
          transition: box-shadow .25s, transform .25s, border-color .25s;
          cursor: pointer;
        }
        .lp-page-card:hover {
          box-shadow: 0 16px 48px rgba(0,0,0,.1), 0 4px 16px rgba(124,58,237,.08);
          transform: translateY(-4px);
          border-color: rgba(124,58,237,.2);
        }

        /* ── card items ──────────────────────────────────────────── */
        .lp-card-item {
          border: 1px solid var(--lp-border); border-radius: 14px;
          background: var(--lp-white); padding: 12px 10px 10px;
          display: flex; flex-direction: column; align-items: center; gap: 5px;
          transition: box-shadow .2s, border-color .2s, transform .2s;
          cursor: default;
        }
        .lp-card-item:hover {
          box-shadow: 0 8px 28px rgba(124,58,237,.12);
          border-color: rgba(124,58,237,.25);
          transform: translateY(-3px);
        }

        /* ── pills + filters ─────────────────────────────────────── */
        .lp-pill {
          display: inline-flex; align-items: center; padding: 3px 9px;
          border-radius: 99px; font-size: 10px; font-weight: 700;
          font-family: var(--lp-mono); letter-spacing: .04em;
        }

        .lp-filter-tab {
          padding: 7px 16px; border-radius: 99px; font-size: 13px;
          font-weight: 600; cursor: pointer; border: 1.5px solid var(--lp-border);
          background: transparent; color: var(--lp-muted);
          transition: all .2s; white-space: nowrap;
        }
        .lp-filter-tab:hover { border-color: var(--lp-purple); color: var(--lp-purple); background: rgba(124,58,237,.04); }
        .lp-filter-tab.active {
          background: linear-gradient(135deg, #7c3aed, #6d28d9);
          border-color: transparent; color: #fff;
          box-shadow: 0 2px 12px rgba(124,58,237,.35);
        }

        /* ── tech highlight cards ────────────────────────────────── */
        .lp-tech-card {
          background: var(--lp-white);
          border: 1px solid var(--lp-border);
          border-radius: 14px; padding: 22px;
          height: 100%; box-sizing: border-box;
          transition: box-shadow .2s, border-color .2s, transform .2s;
        }
        .lp-tech-card:hover {
          box-shadow: 0 8px 32px rgba(0,0,0,.07);
          border-color: rgba(124,58,237,.15);
          transform: translateY(-2px);
        }

        /* ── animations ──────────────────────────────────────────── */
        @keyframes mq-l { from{transform:translateX(0)} to{transform:translateX(-33.333%)} }
        @keyframes mq-r { from{transform:translateX(-33.333%)} to{transform:translateX(0)} }
        @keyframes pulse-g { 0%,100%{opacity:.5;transform:scale(1)} 50%{opacity:1;transform:scale(1.35)} }
        @keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-8px)} }
        .mq-row:hover div { animation-play-state: paused }

        /* ── responsive ──────────────────────────────────────────── */
        @media(max-width:900px){
          .lp-hero-grid { grid-template-columns: 1fr !important; }
          .lp-hero-right { display: none !important; }
          .lp-hero-text { text-align: center !important; }
          .lp-hero-ctas { justify-content: center !important; }
          .lp-pages-grid { grid-template-columns: 1fr 1fr !important; }
          .lp-cards-grid { grid-template-columns: repeat(4,1fr) !important; }
          .lp-steps-grid { grid-template-columns: 1fr !important; }
          .lp-tech-grid  { grid-template-columns: 1fr 1fr !important; }
          .lp-who-grid   { grid-template-columns: 1fr !important; }
        }
        @media(max-width:640px){
          .lp-pages-grid { grid-template-columns: 1fr !important; }
          .lp-cards-grid { grid-template-columns: repeat(3,1fr) !important; }
          .lp-stats-row  { grid-template-columns: repeat(2,1fr) !important; }
          .lp-nav-links  { display: none !important; }
          .lp-tech-grid  { grid-template-columns: 1fr !important; }
        }
        @media(max-width:400px){
          .lp-cards-grid { grid-template-columns: repeat(2,1fr) !important; }
        }
      `}</style>

      <div className="lp" style={{
        fontFamily: "'Inter','Helvetica Neue',system-ui,sans-serif",
        color: "var(--lp-ink)", background: "var(--lp-bg)",
      }}>

        {/* ── NAV ─────────────────────────────────────────────────── */}
        <nav style={{
          position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
          height: 60, padding: "0 32px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: scrolled ? "rgba(6,11,22,0.92)" : "transparent",
          borderBottom: scrolled ? "1px solid rgba(255,255,255,0.07)" : "1px solid transparent",
          backdropFilter: scrolled ? "blur(24px)" : "none",
          WebkitBackdropFilter: scrolled ? "blur(24px)" : "none",
          transition: "background .3s, border-color .3s",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 9,
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 2px 12px rgba(124,58,237,0.5)",
            }}>
              <Swords size={14} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-.02em", color: "#f8fafc" }}>
              Royale<span style={{ color: "#a78bfa" }}>Analytics</span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div className="lp-nav-links" style={{ display: "flex", alignItems: "center", gap: 24 }}>
              {[
                { href: "https://github.com/Gleidisonjr", icon: <IconGithub size={14} />, label: "GitHub" },
                { href: "https://www.linkedin.com/in/gleidisonjr/", icon: <IconLinkedin size={14} />, label: "LinkedIn" },
                { href: "https://api-production-c53d.up.railway.app/docs", label: "API Docs" },
              ].map(({ href, icon, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                  style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 14, fontWeight: 500, color: "rgba(248,250,252,0.55)", textDecoration: "none", transition: "color .15s" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "rgba(248,250,252,0.9)")}
                  onMouseLeave={e => (e.currentTarget.style.color = "rgba(248,250,252,0.55)")}>
                  {icon} {label}
                </a>
              ))}
            </div>
            <button onClick={() => setDark(d => !d)}
              style={{ width: 36, height: 36, borderRadius: 9, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.07)", color: "rgba(248,250,252,0.7)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "all .2s" }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.12)"; e.currentTarget.style.color = "#f8fafc"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.07)"; e.currentTarget.style.color = "rgba(248,250,252,0.7)"; }}>
              {dark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-gradient" style={{ padding: "9px 18px", fontSize: 13 }}>
              Abrir App <ArrowRight size={13} />
            </button>
          </div>
        </nav>

        {/* ── HERO ─────────────────────────────────────────────────── */}
        <section style={{
          background: "#060b16",
          paddingTop: 60,
          minHeight: "100dvh",
          display: "flex", alignItems: "center",
          position: "relative", overflow: "hidden",
        }}>
          {/* Glow orbs */}
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <div style={{
              position: "absolute", top: "10%", left: "-8%",
              width: 800, height: 800, borderRadius: "50%",
              background: "radial-gradient(circle, rgba(124,58,237,0.18) 0%, transparent 65%)",
              filter: "blur(40px)",
            }} />
            <div style={{
              position: "absolute", top: "35%", right: "-6%",
              width: 600, height: 600, borderRadius: "50%",
              background: "radial-gradient(circle, rgba(59,130,246,0.1) 0%, transparent 65%)",
              filter: "blur(40px)",
            }} />
            <div style={{
              position: "absolute", bottom: "5%", left: "40%",
              width: 400, height: 400, borderRadius: "50%",
              background: "radial-gradient(circle, rgba(167,139,250,0.08) 0%, transparent 65%)",
              filter: "blur(30px)",
            }} />
            {/* Dot grid */}
            <div style={{
              position: "absolute", inset: 0,
              backgroundImage: "radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }} />
          </div>

          <div style={{ maxWidth: 1200, margin: "0 auto", padding: "88px 32px 80px", width: "100%", position: "relative" }}>
            <div className="lp-hero-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}>

              {/* Left: text */}
              <div className="lp-hero-text">
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}
                  style={{ marginBottom: 28 }}>
                  <span style={{
                    display: "inline-flex", alignItems: "center", gap: 7,
                    padding: "6px 14px", borderRadius: 99,
                    background: "rgba(255,255,255,0.07)",
                    backdropFilter: "blur(8px)",
                    WebkitBackdropFilter: "blur(8px)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    fontSize: 12, fontWeight: 600, color: "rgba(248,250,252,0.85)",
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981", flexShrink: 0, animation: "pulse-g 2s ease-in-out infinite" }} />
                    Atualizado ao vivo · {(total / 1_000_000).toFixed(2)}M batalhas
                  </span>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .65, delay: .06, ease: [0.16, 1, 0.3, 1] }}
                  style={{ fontSize: "clamp(2.4rem,4.5vw,3.8rem)", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-.04em", margin: "0 0 20px", color: "#f8fafc" }}>
                  Analise o meta do<br />
                  <span style={{
                    background: "linear-gradient(135deg, #c4b5fd, #a78bfa, #7c3aed)",
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}>Clash Royale</span>
                  <br />com dados reais.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .55, delay: .16 }}
                  style={{ fontSize: 17, lineHeight: 1.76, color: "rgba(248,250,252,0.55)", margin: "0 0 36px", maxWidth: 460 }}>
                  168 cartas rankeadas por win rate real. Matchup matrix. Tier list. Perfil de jogador.
                  Tudo baseado em dados, sem opinioes.
                </motion.p>

                <motion.div className="lp-hero-ctas"
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .4, delay: .26 }}
                  style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 28 }}>
                  <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-gradient" style={{ fontSize: 16, padding: "14px 28px" }}>
                    Explorar o Dashboard <ArrowRight size={17} />
                  </button>
                  <a href="https://api-production-c53d.up.railway.app/docs" target="_blank" rel="noopener noreferrer"
                    className="lp-btn lp-btn-glass" style={{ fontSize: 16, padding: "14px 22px" }}>
                    <ExternalLink size={15} /> API Docs
                  </a>
                </motion.div>

                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4 }}
                  style={{ fontSize: 12, color: "rgba(248,250,252,0.35)", display: "flex", alignItems: "center", gap: 6 }}>
                  <CheckCircle2 size={13} style={{ color: "#10b981" }} />
                  Sem cadastro · Sem paywall · 100% gratuito
                </motion.p>
              </div>

              {/* Right: glassmorphism dashboard preview */}
              <motion.div className="lp-hero-right"
                initial={{ opacity: 0, y: 32, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: .75, delay: .18, ease: [0.16, 1, 0.3, 1] }}
                style={{ position: "relative" }}>

                <div style={{
                  borderRadius: 20, overflow: "hidden",
                  background: "rgba(255,255,255,0.05)",
                  backdropFilter: "blur(24px)",
                  WebkitBackdropFilter: "blur(24px)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  boxShadow: "0 40px 100px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04), inset 0 1px 0 rgba(255,255,255,0.08)",
                }}>
                  {/* Browser chrome */}
                  <div style={{ background: "rgba(255,255,255,0.04)", borderBottom: "1px solid rgba(255,255,255,0.07)", padding: "10px 16px", display: "flex", alignItems: "center", gap: 6 }}>
                    {["#FF5F57", "#FFBD2E", "#28CA42"].map(c => (
                      <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c, opacity: 0.8 }} />
                    ))}
                    <div style={{ flex: 1, marginLeft: 8, height: 22, borderRadius: 6, background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", padding: "0 10px", fontSize: 10, color: "rgba(255,255,255,0.3)", fontFamily: "var(--lp-mono)" }}>
                      royaleanalytics.vercel.app/dashboard
                    </div>
                  </div>

                  <div style={{ padding: "16px 16px 14px" }}>
                    {/* Mini nav */}
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, paddingBottom: 10, borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                      <div style={{ width: 20, height: 20, borderRadius: 5, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 6px rgba(124,58,237,0.5)" }}>
                        <Swords size={9} color="#fff" strokeWidth={3} />
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.9)", letterSpacing: "-.01em" }}>RoyaleAnalytics</span>
                      <div style={{ flex: 1 }} />
                      <div style={{ fontSize: 9, fontWeight: 600, color: "#10b981", background: "rgba(16,185,129,0.15)", padding: "2px 7px", borderRadius: 99, border: "1px solid rgba(16,185,129,0.2)" }}>Ao vivo</div>
                    </div>

                    {/* Stats */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 14 }}>
                      {[
                        { v: `${(total/1_000_000).toFixed(1)}M`, l: "Batalhas" },
                        { v: "168", l: "Cartas" },
                        { v: "<50ms", l: "Latência" },
                      ].map(({ v, l }) => (
                        <div key={l} style={{ background: "rgba(255,255,255,0.04)", borderRadius: 8, padding: "8px 10px", textAlign: "center", border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: "rgba(255,255,255,0.9)", letterSpacing: "-.02em", fontFamily: "var(--lp-mono)" }}>{v}</div>
                          <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>{l}</div>
                        </div>
                      ))}
                    </div>

                    <div style={{ fontSize: 9, fontWeight: 700, color: "rgba(255,255,255,0.25)", textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 8, fontFamily: "var(--lp-mono)" }}>
                      Top cartas · win rate
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {topCards.slice(0, 5).map((c, i) => (
                        <div key={c.card_id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 6, background: i === 0 ? "rgba(124,58,237,0.2)" : "transparent" }}>
                          <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", fontFamily: "var(--lp-mono)", width: 10 }}>{i + 1}</span>
                          <img src={c.icon_url} width={16} height={16} />
                          <span style={{ fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.85)", flex: 1 }}>{c.card_name}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: "#10b981", fontFamily: "var(--lp-mono)" }}>
                            {(c.win_rate * 100).toFixed(1)}%
                          </span>
                          <div style={{ width: 16, height: 16, borderRadius: 4, background: ELIXIR_COLOR[c.elixir] ?? "#7c3aed", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 7, fontWeight: 800, color: "#fff", fontFamily: "var(--lp-mono)" }}>
                            {c.elixir}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Floating badge */}
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  style={{
                    position: "absolute", bottom: -18, right: -18,
                    background: "rgba(255,255,255,0.09)",
                    backdropFilter: "blur(14px)",
                    WebkitBackdropFilter: "blur(14px)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: 14, padding: "10px 16px",
                    boxShadow: "0 8px 32px rgba(0,0,0,0.35)",
                    display: "flex", alignItems: "center", gap: 8,
                  }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", animation: "pulse-g 2s ease-in-out infinite" }} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>Dados em tempo real</span>
                </motion.div>

                {/* Stats badge top-left */}
                <motion.div
                  animate={{ y: [0, 5, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                  style={{
                    position: "absolute", top: -14, left: -14,
                    background: "rgba(124,58,237,0.15)",
                    backdropFilter: "blur(14px)",
                    WebkitBackdropFilter: "blur(14px)",
                    border: "1px solid rgba(124,58,237,0.3)",
                    borderRadius: 12, padding: "8px 14px",
                    boxShadow: "0 4px 20px rgba(124,58,237,0.25)",
                    display: "flex", alignItems: "center", gap: 6,
                  }}>
                  <BarChart2 size={12} style={{ color: "#a78bfa" }} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#c4b5fd" }}>Wilson CI · 168 cartas</span>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ── MARQUEE (dark bridge) ──────────────────────────────── */}
        {row1.length > 0 && (
          <section style={{ background: "#0a0f1a", padding: "18px 0", borderTop: "1px solid rgba(255,255,255,0.05)", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <MarqueeStrip cards={row1} />
              <MarqueeStrip cards={row2.length > 0 ? row2 : row1} reverse />
            </div>
          </section>
        )}

        {/* ── STATS BAND ─────────────────────────────────────────── */}
        <section style={{ background: "#0f172a" }}>
          <div className="lp-stats-row" style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(4,1fr)" }}>
            {[
              { label: "BATALHAS ANALISADAS", value: <NumberTicker to={total / 1_000_000} suffix="M" decimals={2} /> },
              { label: "CARTAS RASTREADAS",   value: <NumberTicker to={summary?.total_cards ?? 168} /> },
              { label: "ENDPOINTS REST",      value: <span>30+</span> },
              { label: "CUSTO DE INFRA",      value: <span>~R$25</span> },
            ].map(({ label, value }, i) => (
              <div key={label} style={{
                padding: "56px 24px", textAlign: "center",
                borderRight: i < 3 ? "1px solid rgba(255,255,255,0.06)" : "none",
              }}>
                <p style={{
                  fontSize: "clamp(2rem,3.5vw,3rem)", fontWeight: 800, margin: 0,
                  background: "linear-gradient(135deg, #f8fafc, #c4b5fd)",
                  WebkitBackgroundClip: "text", backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  fontFamily: "var(--lp-mono)", letterSpacing: "-.03em", fontVariantNumeric: "tabular-nums",
                }}>
                  {value}
                </p>
                <p style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", marginTop: 12, letterSpacing: ".16em", textTransform: "uppercase", fontFamily: "var(--lp-mono)" }}>
                  {label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ── COMO FUNCIONA ──────────────────────────────────────── */}
        <section style={{ background: "var(--lp-bg)", padding: "100px 32px" }}>
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 60 }}>
                <span style={{
                  display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: ".14em",
                  textTransform: "uppercase", fontFamily: "var(--lp-mono)",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  WebkitBackgroundClip: "text", backgroundClip: "text",
                  WebkitTextFillColor: "transparent", marginBottom: 14,
                }}>
                  COMO FUNCIONA
                </span>
                <h2 style={{ fontSize: "clamp(1.8rem,3.2vw,2.8rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 14px", color: "var(--lp-ink)", lineHeight: 1.1 }}>
                  De dados brutos a insights em 3 etapas
                </h2>
                <p style={{ fontSize: 16, color: "var(--lp-muted)", maxWidth: 540, margin: "0 auto" }}>
                  Pipeline completo construido do zero: coleta, analise estatistica e visualizacao em tempo real.
                </p>
              </div>
            </Reveal>

            <div className="lp-steps-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20 }}>
              {[
                {
                  num: "01", icon: Database, color: "#7c3aed", gradFrom: "#7c3aed", gradTo: "#a855f7",
                  title: "Coletamos os dados",
                  desc: "Crawler BFS percorre o grafo social de jogadores via API oficial da Supercell, coletando batalhas de todos os niveis de jogo.",
                  detail: "Supercell API · Crawler BFS · PostgreSQL",
                },
                {
                  num: "02", icon: BarChart2, color: "#6d28d9", gradFrom: "#6d28d9", gradTo: "#7c3aed",
                  title: "Analisamos com estatistica",
                  desc: "Wilson Score CI elimina vies de amostras pequenas. SQL com window functions e CTEs. Sem pandas em producao.",
                  detail: "Wilson CI · SQL puro · Cache 2h",
                },
                {
                  num: "03", icon: Zap, color: "#059669", gradFrom: "#059669", gradTo: "#10b981",
                  title: "Voce visualiza ao vivo",
                  desc: "React SPA com TanStack Query busca dados pre-computados da FastAPI. Latencia abaixo de 50ms. Atualiza automaticamente.",
                  detail: "FastAPI · React · TanStack Query",
                },
              ].map(({ num, icon: Icon, color, gradFrom, gradTo, title, desc, detail }) => (
                <Reveal key={num} delay={+num * .04}>
                  <div style={{
                    background: "var(--lp-white)", border: "1px solid var(--lp-border)",
                    borderRadius: 16, padding: "28px 28px 24px", height: "100%", boxSizing: "border-box",
                    transition: "box-shadow .25s, transform .25s, border-color .25s",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.boxShadow = `0 12px 40px rgba(0,0,0,.07)`; e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.borderColor = `${color}33`; }}
                    onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.transform = "none"; e.currentTarget.style.borderColor = "var(--lp-border)"; }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 }}>
                      <div style={{
                        width: 46, height: 46, borderRadius: 13,
                        background: `linear-gradient(135deg, ${gradFrom}22, ${gradTo}11)`,
                        border: `1px solid ${gradFrom}22`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <Icon size={21} style={{ color }} strokeWidth={1.8} />
                      </div>
                      <span style={{ fontSize: 36, fontWeight: 800, color: "var(--lp-border)", fontFamily: "var(--lp-mono)", letterSpacing: "-.04em", lineHeight: 1 }}>{num}</span>
                    </div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 10px", letterSpacing: "-.02em" }}>{title}</h3>
                    <p style={{ fontSize: 13, color: "var(--lp-muted)", lineHeight: 1.72, margin: "0 0 16px" }}>{desc}</p>
                    <span style={{
                      fontSize: 10, fontFamily: "var(--lp-mono)", color,
                      background: `${color}12`, padding: "4px 10px", borderRadius: 99,
                      letterSpacing: ".06em", border: `1px solid ${color}20`,
                    }}>
                      {detail}
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── GALERIA DE PAGINAS ─────────────────────────────────── */}
        <section style={{ background: "var(--lp-alt)", padding: "100px 32px" }}>
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 52 }}>
                <span style={{
                  display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: ".14em",
                  textTransform: "uppercase", fontFamily: "var(--lp-mono)",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  WebkitBackgroundClip: "text", backgroundClip: "text",
                  WebkitTextFillColor: "transparent", marginBottom: 14,
                }}>
                  PAGINAS DISPONIVEIS
                </span>
                <h2 style={{ fontSize: "clamp(1.8rem,3.2vw,2.8rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 14px", color: "var(--lp-ink)", lineHeight: 1.1 }}>
                  14 paginas de analise
                </h2>
                <p style={{ fontSize: 16, color: "var(--lp-muted)", maxWidth: 480, margin: "0 auto" }}>
                  Dados reais, sem paywall. Acesso imediato, sem cadastro.
                </p>
              </div>
            </Reveal>

            <div className="lp-pages-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
              {PAGES.map(({ title, label, desc, accentColor, lightBg, route, mockup }, i) => (
                <Reveal key={title} delay={i * .06}>
                  <div className="lp-page-card" onClick={() => nav(route)}>
                    <div style={{ background: lightBg, borderBottom: `1px solid ${accentColor}20`, minHeight: 130, display: "flex", flexDirection: "column" }}>
                      <div style={{ padding: "8px 12px", borderBottom: `1px solid ${accentColor}18`, display: "flex", alignItems: "center", gap: 5 }}>
                        {["#FF5F57","#FFBD2E","#28CA42"].map(c => (
                          <div key={c} style={{ width: 7, height: 7, borderRadius: "50%", background: c, opacity: 0.8 }} />
                        ))}
                        <span style={{ fontSize: 8, color: accentColor, fontFamily: "var(--lp-mono)", fontWeight: 700, marginLeft: 4, letterSpacing: ".06em" }}>
                          {label.toUpperCase()}
                        </span>
                      </div>
                      <div style={{ flex: 1 }}>{mockup}</div>
                    </div>
                    <div style={{ padding: "16px 18px 18px" }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 6px", letterSpacing: "-.02em" }}>{title}</h3>
                      <p style={{ fontSize: 12, color: "var(--lp-muted)", lineHeight: 1.65, margin: "0 0 14px" }}>{desc}</p>
                      <span style={{ fontSize: 12, fontWeight: 600, color: accentColor, display: "flex", alignItems: "center", gap: 4 }}>
                        Abrir <ArrowRight size={11} />
                      </span>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA BANNER ─────────────────────────────────────────── */}
        <section style={{
          background: "linear-gradient(135deg, #4c1d95, #7c3aed, #6d28d9)",
          padding: "56px 32px", textAlign: "center",
          position: "relative", overflow: "hidden",
        }}>
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            backgroundImage: "radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }} />
          <Reveal>
            <h2 style={{ fontSize: "clamp(1.4rem,2.5vw,2rem)", fontWeight: 800, color: "#fff", margin: "0 0 10px", letterSpacing: "-.03em", position: "relative" }}>
              Os dados estao atualizados agora.
            </h2>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.65)", margin: "0 0 28px", position: "relative" }}>
              {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais processadas.` : "3.26M+ batalhas reais processadas."} Explore sem cadastro.
            </p>
            <button onClick={() => nav("/dashboard")}
              style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 8, padding: "14px 30px", borderRadius: 10, background: "#fff", color: "#6d28d9", fontSize: 15, fontWeight: 700, border: "none", cursor: "pointer", transition: "all .2s", boxShadow: "0 4px 20px rgba(0,0,0,0.2)" }}
              onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 30px rgba(0,0,0,0.25)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "0 4px 20px rgba(0,0,0,0.2)"; }}>
              Explorar agora <ArrowRight size={16} />
            </button>
          </Reveal>
        </section>

        {/* ── CARTAS SHOWCASE ────────────────────────────────────── */}
        <section style={{ background: "var(--lp-bg)", padding: "100px 32px" }}>
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 40 }}>
                <span style={{
                  display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: ".14em",
                  textTransform: "uppercase", fontFamily: "var(--lp-mono)",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  WebkitBackgroundClip: "text", backgroundClip: "text",
                  WebkitTextFillColor: "transparent", marginBottom: 14,
                }}>
                  CATALOGO DE CARTAS
                </span>
                <h2 style={{ fontSize: "clamp(1.8rem,3.2vw,2.8rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 14px", color: "var(--lp-ink)", lineHeight: 1.1 }}>
                  168 cartas. Cada uma analisada.
                </h2>
                <p style={{ fontSize: 16, color: "var(--lp-muted)", maxWidth: 520, margin: "0 auto" }}>
                  Win rate real, elixir e tier calculados sobre {summary ? `${(summary.total_battles/1_000_000).toFixed(2)}M` : "3.26M+"} batalhas com Wilson CI.
                </p>
              </div>
            </Reveal>

            <Reveal delay={.05}>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginBottom: 36 }}>
                {(["Todos", "S", "A", "B", "C", "D"] as const).map(f => {
                  const meta: Record<string, string> = {
                    Todos: "Todos", S: "S Tier", A: "A Tier", B: "B Tier", C: "C Tier", D: "D Tier",
                  };
                  return (
                    <button
                      key={f}
                      onClick={() => setTierFilter(f)}
                      className={`lp-filter-tab${tierFilter === f ? " active" : ""}`}>
                      {meta[f]}
                    </button>
                  );
                })}
              </div>
            </Reveal>

            <div className="lp-cards-grid" style={{ display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 8 }}>
              {filteredCards.map((card, i) => {
                const { tier, color, bg } = getTier(card.win_rate);
                return (
                  <Reveal key={card.card_id} delay={Math.min(i * .015, .3)}>
                    <div className="lp-card-item">
                      <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginBottom: 2 }}>
                        <span className="lp-pill" style={{ background: bg, color, fontSize: 9 }}>{tier}</span>
                        <span className="lp-pill" style={{ background: "rgba(16,185,129,0.12)", color: "#059669", fontSize: 9 }}>Gratis</span>
                      </div>
                      <img src={card.icon_url} alt={card.card_name} width={42} height={42}
                        style={{ filter: "drop-shadow(0 3px 8px rgba(0,0,0,.18))", flexShrink: 0 }} />
                      <span style={{ fontSize: 13, fontWeight: 800, color, fontFamily: "var(--lp-mono)", fontVariantNumeric: "tabular-nums", letterSpacing: "-.02em" }}>
                        {(card.win_rate * 100).toFixed(1)}%
                      </span>
                      <span style={{ fontSize: 9, fontWeight: 600, color: "var(--lp-muted)", textAlign: "center", lineHeight: 1.3, wordBreak: "break-word" }}>
                        {card.card_name}
                      </span>
                      <div style={{
                        width: 18, height: 18, borderRadius: 4,
                        background: ELIXIR_COLOR[card.elixir] ?? "#7c3aed",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 9, fontWeight: 800, color: "#fff", fontFamily: "var(--lp-mono)",
                      }}>
                        {card.elixir}
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>

            {allCards && (
              <div style={{ textAlign: "center", marginTop: 36 }}>
                <p style={{ fontSize: 12, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", marginBottom: 18 }}>
                  Exibindo {filteredCards.length} de {allCards.length} cartas · <a href="#" onClick={e => { e.preventDefault(); nav("/dashboard"); }} style={{ color: "var(--lp-purple)", textDecoration: "none" }}>ver analise completa</a>
                </p>
                <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-gradient">
                  Ver todas as 168 cartas <ArrowRight size={15} />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ── PARA QUEM E ────────────────────────────────────────── */}
        <section style={{ background: "var(--lp-alt)", padding: "100px 32px" }}>
          <div style={{ maxWidth: 960, margin: "0 auto" }}>
            <Reveal>
              <div className="lp-who-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 56, alignItems: "start" }}>
                <div>
                  <span style={{
                    display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: ".14em",
                    textTransform: "uppercase", fontFamily: "var(--lp-mono)",
                    background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                    WebkitBackgroundClip: "text", backgroundClip: "text",
                    WebkitTextFillColor: "transparent", marginBottom: 16,
                  }}>
                    PARA QUEM E
                  </span>
                  <h2 style={{ fontSize: "clamp(1.6rem,2.8vw,2.4rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 16px", color: "var(--lp-ink)", lineHeight: 1.12 }}>
                    Se voce joga Clash Royale e quer entender o meta com dados reais, isso e pra voce.
                  </h2>
                  <button onClick={() => nav("/dashboard")} className="lp-btn lp-btn-gradient" style={{ marginTop: 8 }}>
                    Comecar agora <ArrowRight size={15} />
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { icon: TrendingUp, color: "#7c3aed", title: "Jogadores competitivos", desc: "Que querem saber qual deck tem maior win rate antes de jogar." },
                    { icon: BarChart2, color: "#0891b2", title: "Analistas e criadores", desc: "Que precisam de dados para embasar tier lists e guias." },
                    { icon: Database, color: "#059669", title: "Entusiastas de Data Science", desc: "Que querem ver como um pipeline completo funciona na pratica." },
                    { icon: Zap, color: "#d97706", title: "Recrutadores tech", desc: "Que avaliam portfolio full-stack com API, banco de dados e frontend." },
                    { icon: Swords, color: "#dc2626", title: "Curiosos sobre o meta", desc: "Que querem saber qual carta domina a arena hoje." },
                  ].map(({ icon: Icon, color, title, desc }) => (
                    <div key={title} style={{
                      display: "flex", gap: 14, padding: "14px 16px",
                      background: "var(--lp-white)", borderRadius: 12,
                      border: "1px solid var(--lp-border)",
                      transition: "box-shadow .2s, border-color .2s, transform .2s",
                    }}
                      onMouseEnter={e => { e.currentTarget.style.boxShadow = "0 4px 16px rgba(0,0,0,.06)"; e.currentTarget.style.borderColor = `${color}30`; e.currentTarget.style.transform = "translateX(3px)"; }}
                      onMouseLeave={e => { e.currentTarget.style.boxShadow = "none"; e.currentTarget.style.borderColor = "var(--lp-border)"; e.currentTarget.style.transform = "none"; }}>
                      <div style={{
                        width: 34, height: 34, borderRadius: 9, flexShrink: 0,
                        background: `${color}12`, border: `1px solid ${color}20`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        <Icon size={15} style={{ color }} strokeWidth={1.8} />
                      </div>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 3px" }}>{title}</p>
                        <p style={{ fontSize: 12, color: "var(--lp-muted)", margin: 0, lineHeight: 1.6 }}>{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── TECH HIGHLIGHTS ────────────────────────────────────── */}
        <section style={{ background: "var(--lp-bg)", padding: "84px 32px" }}>
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <Reveal>
              <div style={{ textAlign: "center", marginBottom: 52 }}>
                <span style={{
                  display: "inline-block", fontSize: 11, fontWeight: 700, letterSpacing: ".14em",
                  textTransform: "uppercase", fontFamily: "var(--lp-mono)",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  WebkitBackgroundClip: "text", backgroundClip: "text",
                  WebkitTextFillColor: "transparent", marginBottom: 14,
                }}>
                  ENGENHARIA
                </span>
                <h2 style={{ fontSize: "clamp(1.6rem,2.8vw,2.4rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 8px", color: "var(--lp-ink)", lineHeight: 1.1 }}>
                  Construido de ponta a ponta
                </h2>
                <p style={{ fontSize: 15, color: "var(--lp-muted)" }}>Backend, frontend, pipeline e infra. Por uma pessoa.</p>
              </div>
            </Reveal>

            <div className="lp-tech-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14 }}>
              {[
                { icon: BarChart2,        color: "#7c3aed", t: "Wilson CI",    d: "Ranking robusto que corrige vies estatistico de amostras pequenas e grandes." },
                { icon: Database,         color: "#6d28d9", t: "SQL puro",     d: "Window functions, CTEs e particionamento. Sem pandas em producao." },
                { icon: Zap,              color: "#d97706", t: "Cache 2h",     d: "Queries pre-computadas no startup. Latencia abaixo de 50ms." },
                { icon: CircleDollarSign, color: "#059669", t: "~R$25/mes",   d: "Railway Pro + Vercel Free. Infra completa dentro dos limites do plano." },
              ].map(({ icon: Icon, color, t, d }, i) => (
                <Reveal key={t} delay={i * .05}>
                  <div className="lp-tech-card">
                    <div style={{
                      width: 42, height: 42, borderRadius: 12,
                      background: `${color}12`, border: `1px solid ${color}20`,
                      display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16,
                    }}>
                      <Icon size={18} style={{ color }} strokeWidth={1.8} />
                    </div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "var(--lp-ink)", margin: "0 0 7px" }}>{t}</p>
                    <p style={{ fontSize: 12, color: "var(--lp-muted)", margin: 0, lineHeight: 1.68 }}>{d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── AUTHOR + FINAL CTA ──────────────────────────────────── */}
        <section style={{ background: "#060b16", padding: "100px 32px", position: "relative", overflow: "hidden" }}>
          <div style={{
            position: "absolute", top: "20%", left: "50%", transform: "translateX(-50%)",
            width: 700, height: 400, borderRadius: "50%",
            background: "radial-gradient(circle, rgba(124,58,237,0.12) 0%, transparent 70%)",
            filter: "blur(40px)", pointerEvents: "none",
          }} />
          <div style={{ maxWidth: 580, margin: "0 auto", textAlign: "center", position: "relative" }}>
            <Reveal>
              <div style={{
                width: 68, height: 68, borderRadius: 20,
                background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 22, fontWeight: 800, color: "#fff",
                margin: "0 auto 24px",
                boxShadow: "0 8px 32px rgba(124,58,237,0.5)",
              }}>
                GJ
              </div>

              <h2 style={{ fontSize: "clamp(1.6rem,2.6vw,2.2rem)", fontWeight: 800, letterSpacing: "-.04em", margin: "0 0 12px", color: "#f8fafc" }}>
                Gleidison Jr
              </h2>
              <p style={{ fontSize: 15, lineHeight: 1.8, color: "rgba(248,250,252,0.45)", margin: "0 auto 32px", maxWidth: 420 }}>
                Desenvolvedor apaixonado por Data Science e engenharia de software.
                Royale Analytics foi construido do zero para demonstrar pipeline de dados, APIs RESTful e visualizacao.
              </p>

              <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 56 }}>
                {[
                  { href: "https://www.linkedin.com/in/gleidisonjr/", bg: "#0A66C2", shadow: "rgba(10,102,194,0.4)", icon: <IconLinkedin size={14} />, label: "LinkedIn" },
                  { href: "https://github.com/Gleidisonjr", bg: "rgba(255,255,255,0.08)", shadow: "transparent", icon: <IconGithub size={14} />, label: "GitHub" },
                  { href: "https://github.com/Gleidisonjr/royale-analytics", bg: "rgba(255,255,255,0.08)", shadow: "transparent", icon: <ExternalLink size={13} />, label: "Codigo-fonte" },
                ].map(({ href, bg, shadow, icon, label }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                    style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 18px", borderRadius: 10, background: bg, color: "#fff", fontSize: 13, fontWeight: 600, textDecoration: "none", border: "1px solid rgba(255,255,255,0.1)", transition: "all .2s", boxShadow: shadow !== "transparent" ? `0 2px 12px ${shadow}` : "none" }}
                    onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.opacity = ".85"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.opacity = "1"; }}>
                    {icon} {label}
                  </a>
                ))}
              </div>

              <div style={{ paddingTop: 48, borderTop: "1px solid rgba(255,255,255,0.07)" }}>
                <h3 style={{ fontSize: "clamp(1.3rem,2vw,1.8rem)", fontWeight: 800, letterSpacing: "-.03em", margin: "0 0 10px", color: "#f8fafc" }}>
                  Pronto para explorar os dados?
                </h3>
                <p style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", margin: "0 0 28px", fontFamily: "var(--lp-mono)", letterSpacing: ".14em", textTransform: "uppercase" }}>
                  {summary ? `${(summary.total_battles / 1_000_000).toFixed(2)}M batalhas reais` : "3.26M+ batalhas reais"} · Sem conta · Sem cadastro
                </p>
                <button onClick={() => nav("/dashboard")}
                  className="lp-btn lp-btn-gradient"
                  style={{ fontSize: 16, padding: "15px 34px" }}>
                  Abrir o Dashboard <ArrowRight size={17} />
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── FOOTER ──────────────────────────────────────────────── */}
        <footer style={{
          background: "var(--lp-alt)", padding: "22px 32px",
          borderTop: "1px solid var(--lp-border)",
          display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 24, height: 24, borderRadius: 7, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Swords size={10} color="#fff" strokeWidth={2.5} />
            </div>
            <span style={{ fontSize: 11, color: "var(--lp-muted)", fontFamily: "var(--lp-mono)", letterSpacing: ".06em" }}>
              Royale Analytics · Not affiliated with Supercell · © 2026
            </span>
          </div>
          <div style={{ display: "flex", gap: 22 }}>
            {[
              { href: "https://github.com/Gleidisonjr/royale-analytics", label: "Codigo-fonte" },
              { href: "https://api-production-c53d.up.railway.app/docs", label: "API Docs" },
            ].map(({ href, label }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: 12, color: "var(--lp-muted)", textDecoration: "none", transition: "color .15s" }}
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
