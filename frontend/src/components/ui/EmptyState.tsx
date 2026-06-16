interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: string;
  minHeight?: number;
}

export function EmptyState({
  title = "Sem dados disponíveis",
  description = "A coleta de batalhas está em andamento. Volte em breve.",
  icon = "📊",
  minHeight = 200,
}: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 w-full"
      style={{ minHeight, color: "var(--text-3)" }}
    >
      <span style={{ fontSize: 32 }}>{icon}</span>
      <div className="text-center">
        <p className="text-[13px] font-semibold" style={{ color: "var(--text-2)" }}>
          {title}
        </p>
        <p className="text-[12px] mt-1">{description}</p>
      </div>
    </div>
  );
}
