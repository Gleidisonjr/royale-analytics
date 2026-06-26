interface Props {
  title: string;
  description?: string;
  lastUpdated?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, lastUpdated, children }: Props) {
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", justifyContent: "space-between",
      gap: 16, marginBottom: 28, paddingBottom: 20,
      borderBottom: "1px solid var(--border)",
    }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ width: 3, height: 20, background: "var(--purple)", borderRadius: 2, flexShrink: 0 }} />
          <h1 style={{
            fontSize: 20, fontWeight: 800, letterSpacing: "-.025em",
            color: "var(--text-1)", margin: 0, lineHeight: 1.2,
          }}>
            {title}
          </h1>
        </div>

        {description && (
          <p style={{
            fontSize: 13, marginTop: 6, lineHeight: 1.6,
            color: "var(--text-3)", paddingLeft: 13,
          }}>
            {description}
          </p>
        )}

        {lastUpdated && (
          <p style={{
            fontSize: 10, marginTop: 6,
            color: "var(--text-3)", paddingLeft: 13,
            fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
            letterSpacing: ".08em", textTransform: "uppercase",
          }}>
            Atualizado: {lastUpdated}
          </p>
        )}
      </div>

      {children && <div style={{ flexShrink: 0 }}>{children}</div>}
    </div>
  );
}
