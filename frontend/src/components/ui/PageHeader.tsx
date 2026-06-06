interface Props {
  title: string;
  description?: string;
  lastUpdated?: string;
  children?: React.ReactNode;
}

export function PageHeader({ title, description, lastUpdated, children }: Props) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight" style={{ color: "var(--text-1)" }}>
          {title}
        </h1>
        {description && (
          <p className="text-[14px] mt-1 leading-relaxed" style={{ color: "var(--text-3)" }}>
            {description}
          </p>
        )}
        {lastUpdated && (
          <p className="text-[11px] mt-1.5 font-medium" style={{ color: "var(--text-3)" }}>
            Atualizado: {lastUpdated}
          </p>
        )}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}
