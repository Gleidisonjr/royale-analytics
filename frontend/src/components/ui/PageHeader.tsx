interface Props {
  title: string;
  description?: string;
  lastUpdated?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, lastUpdated, children }: Props) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6 pb-5" style={{ borderBottom: "1px solid var(--border)" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
          <div style={{ width: 18, height: 2, background: "var(--purple)", flexShrink: 0, borderRadius: 1 }} />
          <h1 className="text-[22px] font-bold tracking-tight" style={{ color: "var(--text-1)" }}>
            {title}
          </h1>
        </div>
        {description && (
          <p className="text-[14px] mt-1.5 leading-relaxed" style={{ color: "var(--text-3)", paddingLeft: 28 }}>
            {description}
          </p>
        )}
        {lastUpdated && (
          <p className="text-[11px] mt-1.5 font-medium" style={{ color: "var(--text-3)", paddingLeft: 28, fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace" }}>
            ↻ {lastUpdated}
          </p>
        )}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}
