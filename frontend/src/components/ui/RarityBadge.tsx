import { clsx } from "clsx";

const colors: Record<string, string> = {
  common:    "bg-slate-600 text-slate-200",
  rare:      "bg-amber-700 text-amber-100",
  epic:      "bg-purple-700 text-purple-100",
  legendary: "bg-yellow-600 text-yellow-100",
  champion:  "bg-red-700 text-red-100",
};

export function RarityBadge({ rarity }: { rarity: string }) {
  return (
    <span className={clsx("text-[10px] px-1.5 py-0.5 rounded font-medium capitalize", colors[rarity] ?? "bg-slate-700")}>
      {rarity}
    </span>
  );
}
