import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart2, Swords, ExternalLink,
  Database, TrendingUp, Users, Zap, Shield, Star,
  ArrowRight, Moon, Sun, ChevronRight,
} from "lucide-react";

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
import { metaApi } from "../lib/api";
import { formatBattleCount } from "../lib/format";

const FEATURES = [
  {
    icon: BarChart2,
    title: "Meta Analysis",
    desc: "Win rate e popularidade de todas as 168 cartas, com Wilson Confidence Interval para rankings estatisticamente robustos.",
  },
  {
    icon: Swords,
    title: "Matchup Matrix",
    desc: "Qual carta vence qual? Matriz completa de confrontos diretos calculada sobre milhões de batalhas reais.",
  },
  {
    icon: TrendingUp,
    title: "Trends & Hipóteses",
    desc: "15+ análises: elixir médio, arquétipos de deck, vantagem de nível, ciclo rápido, diversidade do meta.",
  },
  {
    icon: Users,
    title: "Perfil de Jogador",
    desc: "Busca qualquer jogador pelo #TAG: deck atual, histórico de batalhas, coleção e arquétipo de jogo.",
  },
  {
    icon: Zap,
    title: "Card Recommender",
    desc: "Sugere o melhor deck baseado no nível de carta do jogador — otimiza para o que você realmente pode jogar.",
  },
  {
    icon: Star,
    title: "Tier List",
    desc: "Classificação S/A/B/C/D por faixa de troféus, atualizada com cada nova coleta de dados.",
  },
];

const TECH_STACK = [
  { label: "FastAPI", color: "#059669", desc: "API REST + docs automáticos" },
  { label: "PostgreSQL", color: "#2563eb", desc: "3.26M+ batalhas indexadas" },
  { label: "React + TS", color: "#7c3aed", desc: "SPA com TanStack Query" },
  { label: "Recharts", color: "#d97706", desc: "Visualizações interativas" },
  { label: "Railway", color: "#0f172a", desc: "Backend + DB em produção" },
  { label: "Vercel", color: "#000000", desc: "Frontend com CDN global" },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const { data: summary } = useQuery({
    queryKey: ["summary"],
    queryFn: metaApi.summary,
    staleTime: 5 * 60 * 1000,
  });

  const battleCount = formatBattleCount(summary?.total_battles);

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", color: "var(--text-1)" }}>

      {/* ── Nav ── */}
      <header
        className="sticky top-0 z-50 flex items-center justify-between px-6 h-14"
        style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: "linear-gradient(135deg, var(--purple), var(--purple-hi))" }}
          >
            <Swords size={13} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="font-bold text-[15px]">
            Royale<span style={{ color: "var(--purple)" }}>Analytics</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="https://github.com/Gleidisonjr"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[13px] font-medium transition-colors"
            style={{ color: "var(--text-2)" }}
          >
            <IconGithub size={15} />
            <span className="hidden sm:inline">GitHub</span>
          </a>
          <a
            href="https://www.linkedin.com/in/gleidisonjr/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[13px] font-medium transition-colors"
            style={{ color: "var(--text-2)" }}
          >
            <IconLinkedin size={15} />
            <span className="hidden sm:inline">LinkedIn</span>
          </a>
          <button
            onClick={() => setDark(d => !d)}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-2)" }}
          >
            {dark ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "var(--purple)" }}
          >
            Abrir App
            <ChevronRight size={13} />
          </button>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="max-w-4xl mx-auto px-6 pt-20 pb-16 text-center">
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-semibold mb-6"
          style={{ background: "var(--purple-light)", color: "var(--purple)", border: "1px solid #ddd6fe" }}
        >
          <span className="w-1.5 h-1.5 rounded-full inline-block animate-pulse" style={{ background: "var(--purple)" }} />
          Dados reais · Atualizado automaticamente
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold leading-tight mb-5" style={{ color: "var(--text-1)" }}>
          Analytics profissional para{" "}
          <span style={{ color: "var(--purple)" }}>Clash Royale</span>
        </h1>

        <p className="text-lg max-w-2xl mx-auto mb-4" style={{ color: "var(--text-2)", lineHeight: 1.7 }}>
          Plataforma de Data Science com{" "}
          <strong>{summary ? battleCount : "3.26M+"} batalhas reais</strong> analisadas.
          Descubra quais cartas dominam o meta, encontre counters, explore o perfil de qualquer jogador
          e muito mais — tudo com dados estatisticamente válidos.
        </p>

        <p className="text-[14px] max-w-xl mx-auto mb-10" style={{ color: "var(--text-3)" }}>
          Projeto de portfólio desenvolvido por{" "}
          <a
            href="https://www.linkedin.com/in/gleidisonjr/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--purple)", textDecoration: "none", fontWeight: 600 }}
          >
            Gleidison Jr
          </a>
          {" "}— engenharia de dados, backend Python e frontend React de ponta a ponta.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 px-6 py-3 rounded-xl text-[15px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "var(--purple)" }}
          >
            Ver o Dashboard
            <ArrowRight size={16} />
          </button>
          <a
            href="https://api-production-c53d.up.railway.app/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-6 py-3 rounded-xl text-[15px] font-semibold transition-colors"
            style={{
              background: "var(--surface-2)",
              color: "var(--text-1)",
              border: "1px solid var(--border)",
              textDecoration: "none",
            }}
          >
            <ExternalLink size={15} />
            API Docs
          </a>
        </div>

        {/* Stats strip */}
        {summary && (
          <div
            className="mt-12 flex flex-wrap items-center justify-center gap-8 py-5 px-8 rounded-2xl"
            style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
          >
            {[
              { label: "Batalhas analisadas", value: battleCount },
              { label: "Cartas rastreadas", value: `${summary.total_cards}` },
              { label: "Janela de dados", value: "30 dias" },
              { label: "Elixir médio (vitória)", value: summary.avg_elixir_winner?.toFixed(2) },
            ].map(({ label, value }) => (
              <div key={label} className="text-center">
                <p className="text-2xl font-bold" style={{ color: "var(--text-1)" }}>{value}</p>
                <p className="text-[12px] mt-0.5" style={{ color: "var(--text-3)" }}>{label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── O que é Clash Royale ── */}
      <section
        className="py-16"
        style={{ background: "var(--surface-2)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}
      >
        <div className="max-w-3xl mx-auto px-6">
          <div className="flex items-center gap-2 mb-4">
            <Shield size={18} style={{ color: "var(--purple)" }} />
            <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: "var(--purple)" }}>
              Contexto do jogo
            </span>
          </div>
          <h2 className="text-2xl font-bold mb-4" style={{ color: "var(--text-1)" }}>
            O que é Clash Royale?
          </h2>
          <div className="space-y-3 text-[15px]" style={{ color: "var(--text-2)", lineHeight: 1.75 }}>
            <p>
              <strong style={{ color: "var(--text-1)" }}>Clash Royale</strong> é um jogo mobile competitivo
              da Supercell com mais de <strong>100 milhões</strong> de jogadores ativos. O objetivo é destruir
              a torre do oponente usando um deck de 8 cartas escolhido antes da partida.
            </p>
            <p>
              Cada carta custa <strong>elixir</strong> (recurso que regenera ao longo da batalha).
              A combinação certa de cartas — equilíbrio entre custo, função e sinergia — é o que separa
              jogadores iniciantes dos competitivos. Existem <strong>168 cartas</strong> diferentes,
              tornando a análise do "meta" (as estratégias mais eficazes do momento) um problema
              genuinamente complexo de Data Science.
            </p>
            <p>
              Este projeto coleta batalhas via <strong>API oficial da Supercell</strong>, armazena em
              PostgreSQL e calcula métricas como win rate com intervalos de confiança, sinergias entre
              cartas, e arquétipos de deck — trazendo para o Clash Royale o mesmo rigor analítico
              aplicado a esportes profissionais.
            </p>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section className="max-w-4xl mx-auto px-6 py-16">
        <div className="text-center mb-12">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Database size={18} style={{ color: "var(--purple)" }} />
            <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: "var(--purple)" }}>
              Funcionalidades
            </span>
          </div>
          <h2 className="text-2xl font-bold" style={{ color: "var(--text-1)" }}>O que você encontra aqui</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="p-5 rounded-xl transition-colors"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
              }}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center mb-3"
                style={{ background: "var(--purple-light)" }}
              >
                <Icon size={17} style={{ color: "var(--purple)" }} />
              </div>
              <h3 className="font-semibold text-[14px] mb-1.5" style={{ color: "var(--text-1)" }}>{title}</h3>
              <p className="text-[13px] leading-relaxed" style={{ color: "var(--text-2)" }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Stack técnica ── */}
      <section
        className="py-16"
        style={{ background: "var(--surface-2)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}
      >
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-10">
            <div className="flex items-center justify-center gap-2 mb-3">
              <Zap size={18} style={{ color: "var(--purple)" }} />
              <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: "var(--purple)" }}>
                Stack técnica
              </span>
            </div>
            <h2 className="text-2xl font-bold" style={{ color: "var(--text-1)" }}>Construído de ponta a ponta</h2>
            <p className="text-[14px] mt-2" style={{ color: "var(--text-3)" }}>
              Backend, frontend, pipeline de dados e infraestrutura — desenvolvido por uma pessoa só.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {TECH_STACK.map(({ label, color, desc }) => (
              <div
                key={label}
                className="flex items-start gap-3 p-4 rounded-xl"
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
              >
                <div
                  className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0"
                  style={{ background: color }}
                />
                <div>
                  <p className="font-semibold text-[13px]" style={{ color: "var(--text-1)" }}>{label}</p>
                  <p className="text-[12px] mt-0.5" style={{ color: "var(--text-3)" }}>{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div
            className="mt-8 p-5 rounded-xl text-[13px] leading-relaxed"
            style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-2)" }}
          >
            <strong style={{ color: "var(--text-1)" }}>Arquitetura:</strong>{" "}
            Crawler BFS em Python coleta batalhas via API Supercell → armazena em PostgreSQL (Railway) →
            FastAPI computa analytics com SQL puro (sem pandas em produção) →
            React frontend consome a API com cache inteligente via TanStack Query.
            Todo o stack roda por <strong style={{ color: "var(--text-1)" }}>~$5/mês</strong>.
          </div>
        </div>
      </section>

      {/* ── Autor ── */}
      <section className="max-w-3xl mx-auto px-6 py-16 text-center">
        <div className="flex items-center justify-center gap-2 mb-4">
          <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: "var(--purple)" }}>
            Sobre o autor
          </span>
        </div>
        <h2 className="text-2xl font-bold mb-3" style={{ color: "var(--text-1)" }}>Gleidison Jr</h2>
        <p className="text-[15px] max-w-lg mx-auto mb-8" style={{ color: "var(--text-2)", lineHeight: 1.7 }}>
          Desenvolvedor apaixonado por Data Science e engenharia de software.
          Este projeto foi construído do zero para demonstrar habilidades em
          pipeline de dados, APIs RESTful e visualização de dados aplicados a um
          problema real e divertido.
        </p>

        <div className="flex items-center justify-center gap-4">
          <a
            href="https://www.linkedin.com/in/gleidisonjr/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "#0a66c2", textDecoration: "none" }}
          >
            <IconLinkedin size={16} />
            LinkedIn
          </a>
          <a
            href="https://github.com/Gleidisonjr"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              color: "var(--text-1)",
              textDecoration: "none",
            }}
          >
            <IconGithub size={16} />
            GitHub
          </a>
          <a
            href="https://github.com/Gleidisonjr/royale-analytics"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14px] font-semibold transition-colors"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              color: "var(--text-1)",
              textDecoration: "none",
            }}
          >
            <ExternalLink size={15} />
            Código fonte
          </a>
        </div>
      </section>

      {/* ── CTA final ── */}
      <section
        className="py-14 text-center"
        style={{ background: "var(--purple)", color: "white" }}
      >
        <h2 className="text-2xl font-bold mb-2">Pronto para explorar os dados?</h2>
        <p className="text-[15px] mb-8 opacity-80">
          {summary ? battleCount : "3.26M+"} batalhas reais. Nenhuma conta necessária.
        </p>
        <button
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-2 mx-auto px-7 py-3 rounded-xl text-[15px] font-bold transition-opacity hover:opacity-90"
          style={{ background: "white", color: "var(--purple)" }}
        >
          Abrir o Dashboard
          <ArrowRight size={16} />
        </button>
      </section>

      {/* ── Footer ── */}
      <footer
        className="px-6 py-4 text-center text-[12px]"
        style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", color: "var(--text-3)" }}
      >
        <span>Royale Analytics — Dados via API oficial Supercell · Not affiliated with Supercell</span>
        <span className="mx-2">·</span>
        <a
          href="https://github.com/Gleidisonjr/royale-analytics"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--text-3)", textDecoration: "none" }}
        >
          Ver código no GitHub
        </a>
      </footer>
    </div>
  );
}
