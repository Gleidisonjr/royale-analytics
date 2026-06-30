import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileArchive, Calendar, HardDrive } from "lucide-react";
import axios from "axios";
import { PageHeader } from "../components/ui/PageHeader";
import { EmptyState } from "../components/ui/EmptyState";

interface ArchiveMonth {
  year: number;
  month: number;
  month_label: string;
  days: string[];
  day_count: number;
  file_count: number;
  size_mb: number;
  repo_url: string;
}

interface ArchiveList {
  available: boolean;
  reason?: string;
  repo?: string;
  total_files: number;
  total_months: number;
  months: ArchiveMonth[];
}

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? "/api", timeout: 20_000 });

function fetchArchive(): Promise<ArchiveList> {
  return api.get<ArchiveList>("/archive/list").then(r => r.data);
}

const MONTH_COLORS = [
  "#7c3aed", "#6d28d9", "#5b21b6", "#4c1d95",
  "#6d28d9", "#5b21b6", "#4c1d95", "#3b0764",
  "#7c3aed", "#8b5cf6", "#a78bfa", "#c4b5fd",
];

function CalendarGrid({ days, year, month }: { days: string[]; year: number; month: number }) {
  const daySet = new Set(days);
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = new Date(year, month - 1, 1).getDay();

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div>
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
          <div key={i} className="text-center text-[9px] font-semibold" style={{ color: "var(--text-3)" }}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, i) => {
          if (day === null) return <div key={i} />;
          const dateStr = `${String(day).padStart(2, "0")}`;
          const hasData = daySet.has(dateStr);
          return (
            <div
              key={i}
              className="aspect-square rounded flex items-center justify-center text-[9px] font-medium"
              style={{
                background: hasData ? "var(--purple-light)" : "var(--surface-2)",
                color: hasData ? "var(--purple)" : "var(--text-3)",
                border: hasData ? "1px solid var(--purple)" : "1px solid transparent",
              }}
              title={hasData ? `${day}/${month}/${year} â€” dados arquivados` : undefined}
            >
              {day}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ArchivePage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["archive-list"],
    queryFn: fetchArchive,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Season Archive" description="HistÃ³rico de batalhas arquivadas no GitHub." />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="card h-64 animate-pulse" style={{ background: "var(--surface-2)" }} />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data?.available) {
    return (
      <div className="space-y-5">
        <PageHeader title="Season Archive" description="HistÃ³rico de batalhas arquivadas no GitHub." />
        <EmptyState
          icon="ðŸ“¦"
          title="Archive indisponÃ­vel"
          description={data?.reason ?? "GitHub nÃ£o configurado ou sem dados arquivados."}
        />
      </div>
    );
  }

  if (data.months.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader title="Season Archive" description="HistÃ³rico de batalhas arquivadas no GitHub." />
        <EmptyState
          icon="ðŸ—„ï¸"
          title="Nenhum dado arquivado ainda"
          description="O archive automÃ¡tico roda diariamente e preserva batalhas com mais de 7 dias."
        />
      </div>
    );
  }

  const totalDays  = data.months.reduce((s, m) => s + m.day_count, 0);
  const totalSizeMb = data.months.reduce((s, m) => s + m.size_mb, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <PageHeader
          title="Season Archive"
          description="Batalhas histÃ³ricas arquivadas automaticamente no GitHub â€” 4 snapshots/dia (T00, T06, T12, T18 UTC)."
        />
        {data.repo && (
          <a
            href={`https://github.com/${data.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[12px] font-medium px-3 py-1.5 rounded-lg transition-colors flex-shrink-0"
            style={{ background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
          >
            <ExternalLink size={12} />
            Ver repositÃ³rio
          </a>
        )}
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Meses arquivados", value: data.total_months, icon: Calendar },
          { label: "Dias com dados",   value: totalDays,          icon: Calendar },
          { label: "Arquivos .ndjson.gz", value: data.total_files, icon: FileArchive },
          { label: "Tamanho total",    value: `${totalSizeMb.toFixed(0)} MB`, icon: HardDrive },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="card-sm flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: "var(--purple-light)" }}>
              <Icon size={15} style={{ color: "var(--purple)" }} />
            </div>
            <div>
              <p className="text-[11px]" style={{ color: "var(--text-3)" }}>{label}</p>
              <p className="text-[15px] font-bold tabular-nums" style={{ color: "var(--text-1)" }}>
                {typeof value === "number" ? value.toLocaleString("pt-BR") : value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Month cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[...data.months].reverse().map((m, idx) => (
          <div key={`${m.year}-${m.month}`} className="card space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ background: MONTH_COLORS[idx % MONTH_COLORS.length] }}
                />
                <p className="text-[14px] font-bold" style={{ color: "var(--text-1)" }}>{m.month_label}</p>
              </div>
              <a
                href={m.repo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[11px] transition-colors"
                style={{ color: "var(--text-3)" }}
                onMouseEnter={e => (e.currentTarget.style.color = "var(--purple)")}
                onMouseLeave={e => (e.currentTarget.style.color = "var(--text-3)")}
              >
                <ExternalLink size={11} />
                GitHub
              </a>
            </div>

            <CalendarGrid days={m.days} year={m.year} month={m.month} />

            <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--text-3)" }}>
              <span>{m.day_count} dias Â· {m.file_count} arquivos</span>
              <span>{m.size_mb.toFixed(1)} MB</span>
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-center" style={{ color: "var(--text-3)" }}>
        Formato: <code>data/battles/&#123;ano&#125;/&#123;mm&#125;/&#123;dd&#125;/battles_&#123;data&#125;_T&#123;hh&#125;.ndjson.gz</code>
        {" Â· "}Arquivamento automÃ¡tico diÃ¡rio Ã s 03h UTC
      </p>
    </div>
  );
}

