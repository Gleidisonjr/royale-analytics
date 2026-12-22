export function wrColor(wr: number): string {
  if (wr > 0.55) return "var(--wr-vhigh)";
  if (wr > 0.51) return "var(--wr-high)";
  if (wr >= 0.49) return "var(--wr-mid)";
  if (wr >= 0.45) return "var(--wr-low)";
  return "var(--wr-vlow)";
}

export function wrBg(wr: number): string {
  if (wr > 0.55) return "var(--green-light)";
  if (wr > 0.51) return "#f0fdf9";
  if (wr >= 0.49) return "var(--surface-2)";
  if (wr >= 0.45) return "var(--gold-light)";
  return "var(--red-light)";
}

interface Props {
  wr: number;
  showBar?: boolean;
}

export function WinRateCell({ wr, showBar = false }: Props) {
  const color = wrColor(wr);
  const barPct = Math.max(0, Math.min(100, ((wr - 0.40) / 0.22) * 100));

  return (
    <div className="flex items-center gap-2 justify-end">
      {showBar && (
        <div className="w-12 h-1.5 rounded-full flex-shrink-0" style={{ background: "var(--border)" }}>
          <div className="h-full rounded-full" style={{ width: `${barPct}%`, background: color }} />
        </div>
      )}
      <span className="font-bold text-[13px] tabular-nums" style={{ color }}>
        {(wr * 100).toFixed(1)}%
      </span>
    </div>
  );
}
