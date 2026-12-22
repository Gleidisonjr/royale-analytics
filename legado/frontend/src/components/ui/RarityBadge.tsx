const CLASS: Record<string, string> = {
  common:    "badge-common",
  rare:      "badge-rare",
  epic:      "badge-epic",
  legendary: "badge-legendary",
  champion:  "badge-champion",
};

export function RarityBadge({ rarity }: { rarity: string }) {
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold capitalize ${CLASS[rarity?.toLowerCase()] ?? "badge-common"}`}>
      {rarity}
    </span>
  );
}
