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

const ACCENT: Record<string, { color: string; bg: string }> = {
  blue:   { color: "var(--blue)",   bg: "var(--blue-light)"   },
  gold:   { color: "var(--gold)",   bg: "var(--gold-light)"   },
  green:  { color: "var(--green)",  bg: "var(--green-light)"  },
  red:    { color: "var(--red)",    bg: "var(--red-light)"    },
  purple: { color: "var(--purple)", bg: "var(--purple-light)" },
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
  const { color, bg } = ACCENT[accent];

  const numeric = typeof value === "number"
    ? value
    : typeof value === "string" && /^[\d,]+$/.test(value.replace(/,/g, ""))
      ? parseInt(value.replace(/,/g, ""), 10)
      : null;

  const animated     = useCountUp(numeric ?? 0, 700);
  const displayValue = numeric !== null ? animated.toLocaleString() : value;

  return (
    <div
      className={cn("card-sm flex flex-col gap-2", className)}
      style={{ position: "relative", overflow: "hidden" }}
    >
      {/* accent stripe */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0,
        height: 2, background: color,
        borderRadius: "4px 4px 0 0",
      }} />

      <span style={{
        fontSize: 9, fontWeight: 700,
        letterSpacing: ".16em", textTransform: "uppercase",
        color: "var(--text-3)",
        fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
        marginTop: 6,
      }}>
        {label}
      </span>

      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{
          fontSize: "1.9rem", fontWeight: 800, lineHeight: 1,
          color, fontVariantNumeric: "tabular-nums",
          fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
          letterSpacing: "-.03em",
        }}>
          {displayValue}
        </span>
      </div>

      {trend && (
        <span style={{
          fontSize: 11, fontWeight: 600,
          color: trend.value >= 0 ? "var(--green)" : "var(--red)",
          fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
        }}>
          {trend.value >= 0 ? "+" : ""}{trend.value}% {trend.label}
        </span>
      )}

      {sub && (
        <span style={{
          fontSize: 11, lineHeight: 1.4, color: "var(--text-3)",
          fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
        }}>
          {sub}
        </span>
      )}

      {/* background tint */}
      <div style={{
        position: "absolute", bottom: 0, right: 0,
        width: 48, height: 48, borderRadius: "50%",
        background: bg, opacity: .5, pointerEvents: "none",
        transform: "translate(30%, 30%)",
      }} />
    </div>
  );
}
