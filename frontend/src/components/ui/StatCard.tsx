import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { Trophy, CheckCircle, XCircle, Info } from "lucide-react";

interface Props {
  label: string;
  value: string | number;
  sub?: string;
  accent?: "gold" | "blue" | "green" | "red";
  className?: string;
}

const accentConfig = {
  gold: {
    text:   "text-[#f5a623]",
    border: "border-l-[#f5a623]",
    glow:   "glow-gold",
    icon:   Trophy,
    iconCls:"text-[#f5a623]/60",
    bg:     "from-[#f5a623]/5 to-transparent",
  },
  blue: {
    text:   "text-[#58a6ff]",
    border: "border-l-[#58a6ff]",
    glow:   "glow-blue",
    icon:   Info,
    iconCls:"text-[#58a6ff]/60",
    bg:     "from-[#58a6ff]/5 to-transparent",
  },
  green: {
    text:   "text-[#3fb950]",
    border: "border-l-[#3fb950]",
    glow:   "glow-green",
    icon:   CheckCircle,
    iconCls:"text-[#3fb950]/60",
    bg:     "from-[#3fb950]/5 to-transparent",
  },
  red: {
    text:   "text-[#f85149]",
    border: "border-l-[#f85149]",
    glow:   "glow-red",
    icon:   XCircle,
    iconCls:"text-[#f85149]/60",
    bg:     "from-[#f85149]/5 to-transparent",
  },
};

function useCountUp(target: number, duration = 900): number {
  const [display, setDisplay] = useState(0);
  const rafRef  = useRef<number>(0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    startRef.current = null;
    const step = (ts: number) => {
      if (startRef.current === null) startRef.current = ts;
      const elapsed = ts - startRef.current;
      const progress = Math.min(elapsed / duration, 1);
      // ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return display;
}

export function StatCard({ label, value, sub, accent = "blue", className }: Props) {
  const cfg = accentConfig[accent];
  const Icon = cfg.icon;

  // Numeric animation: only if value is a pure number or ends with % or k
  const numericValue = typeof value === "number"
    ? value
    : typeof value === "string" && /^[\d,]+$/.test(value.replace(/,/g, ""))
      ? parseInt(value.replace(/,/g, ""), 10)
      : null;

  const animated = useCountUp(numericValue ?? 0, 900);
  const displayValue = numericValue !== null
    ? animated.toLocaleString()
    : value;

  return (
    <div
      className={clsx(
        "card flex flex-col gap-1.5 border-l-[3px] relative overflow-hidden transition-all duration-300 hover:translate-y-[-2px]",
        cfg.border,
        cfg.glow,
        className
      )}
    >
      {/* Accent gradient overlay */}
      <div className={clsx("absolute inset-0 bg-gradient-to-br pointer-events-none", cfg.bg)} />

      {/* Icon top-right */}
      <div className={clsx("absolute top-3 right-3", cfg.iconCls)}>
        <Icon size={18} strokeWidth={1.5} />
      </div>

      <span className="text-[11px] text-slate-400 uppercase tracking-widest font-medium relative z-10">{label}</span>

      <span
        className={clsx("text-2xl font-bold relative z-10 tabular-nums", cfg.text)}
        style={{ animation: "countUp 0.4s ease-out both" }}
      >
        {displayValue}
      </span>

      {sub && <span className="text-[11px] text-slate-500 relative z-10">{sub}</span>}
    </div>
  );
}
