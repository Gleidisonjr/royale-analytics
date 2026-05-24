interface Props {
  height?: number | string;
  width?: number | string;
  className?: string;
  rounded?: "sm" | "md" | "lg" | "full";
}

const roundedMap = {
  sm:   "rounded-sm",
  md:   "rounded-md",
  lg:   "rounded-lg",
  full: "rounded-full",
};

export function LoadingSkeleton({ height = 16, width = "100%", className = "", rounded = "md" }: Props) {
  return (
    <div
      className={`skeleton ${roundedMap[rounded]} ${className}`}
      style={{
        height: typeof height === "number" ? `${height}px` : height,
        width:  typeof width  === "number" ? `${width}px`  : width,
      }}
      aria-hidden="true"
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="card space-y-3 animate-pulse">
      <LoadingSkeleton height={12} width="40%" rounded="md" />
      <LoadingSkeleton height={28} width="60%" rounded="md" />
      <LoadingSkeleton height={10} width="50%" rounded="md" />
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }: { cols?: number }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-3 px-2">
          <LoadingSkeleton height={12} width={i === 1 ? "80%" : "50%"} rounded="sm" />
        </td>
      ))}
    </tr>
  );
}

export function SkeletonBlock({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <LoadingSkeleton key={i} height={14} width={`${90 - i * 10}%`} rounded="md" />
      ))}
    </div>
  );
}
