import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string | number;
  sub?: string;
  accent?: "blue" | "gold" | "green" | "red" | "purple";
  trend?: { value: number; label?: string };
  className?: string;
}

const ACCENT: Record<string, { text: string; border: string; bg: string }> = {
  blue:   { text: "var(--blue)",   border: "var(--blue)",   bg: "var(--blue-light)"   },
  gold:   { text: "var(--gold)",   border: "var(--gold)",   bg: "var(--gold-light)"   },
  green:  { text: "var(--green)",  border: "var(--green)",  bg: "var(--green-light)"  },
  red:    { text: "var(--red)",    border: "var(--red)",    bg: "var(--red-light)"    },
  purple: { text: "var(--purple)", border: "var(--purple)", bg: "var(--purple-light)" },
};

function useCountUp(target: number, duration = 700): number {
  const [display, setDisplay] = useState(0);
  const rafRef   = useRef<number>(0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    startRef.current = null;
    const step = (ts: number) => {
      if (startRef.current === null) startRef.current = ts;
      const p = Math.min((ts - startRef.current) / duration, 1);
      setDisplay(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return display;
}

export function StatCard({ label, value, sub, accent = "purple", trend, className = "" }: Props) {
  const colors = ACCENT[accent];

  const numeric = typeof value === "number"
    ? value
    : typeof value === "string" && /^[\d,]+$/.test(value.replace(/,/g, ""))
      ? parseInt(value.replace(/,/g, ""), 10)
      : null;

  const animated     = useCountUp(numeric ?? 0, 700);
  const displayValue = numeric !== null ? animated.toLocaleString() : value;

  return (
    <div
      className={cn("card-sm flex flex-col gap-1.5 group", className)}
      style={{ borderTop: `2px solid ${colors.border}` }}
    >
      <span className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-3)", letterSpacing: ".12em", fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace" }}>
        {label}
      </span>

      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums leading-none" style={{ color: colors.text, fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace" }}>
          {displayValue}
        </span>
      </div>

      {trend && (
        <span
          className="text-[11px] font-semibold"
          style={{ color: trend.value >= 0 ? "var(--green)" : "var(--red)" }}
        >
          {trend.value >= 0 ? "+" : ""}{trend.value}% {trend.label}
        </span>
      )}

      {sub && (
        <span className="text-[12px] leading-tight" style={{ color: "var(--text-3)" }}>
          {sub}
        </span>
      )}
    </div>
  );
}
