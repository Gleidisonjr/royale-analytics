interface Props {
  cost: number | string;
  className?: string;
}

export function ElixirGem({ cost, className = "" }: Props) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums font-bold text-[13px] ${className}`}>
      <span
        className="inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-black text-white"
        style={{ background: "var(--elixir)" }}
      >
        ◆
      </span>
      <span style={{ color: "var(--text-1)" }}>{cost}</span>
    </span>
  );
}
