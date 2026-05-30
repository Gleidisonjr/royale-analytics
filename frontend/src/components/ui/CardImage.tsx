interface CardImageProps {
  iconUrl: string;
  name: string;
  elixir?: number;
  size?: "sm" | "md" | "lg";
  userLevel?: number;
  showTooltip?: boolean;
}

const SIZE = {
  sm: { img: "w-9 h-9",  dot: "w-4 h-4 text-[9px]",  lvl: "text-[8px]"  },
  md: { img: "w-12 h-12", dot: "w-5 h-5 text-[10px]", lvl: "text-[9px]"  },
  lg: { img: "w-16 h-16", dot: "w-5 h-5 text-[10px]", lvl: "text-[10px]" },
};

export function CardImage({ iconUrl, name, elixir, size = "md", userLevel, showTooltip = true }: CardImageProps) {
  const s = SIZE[size];
  return (
    <div className={`relative group flex-shrink-0 ${s.img}`}>
      {iconUrl ? (
        <img src={iconUrl} alt={name} className="w-full h-full object-contain drop-shadow-sm" />
      ) : (
        <div className="w-full h-full rounded bg-[#21262d] flex items-center justify-center text-[9px] text-slate-500">
          {name.slice(0, 3)}
        </div>
      )}

      {/* Elixir badge */}
      {elixir != null && elixir > 0 && (
        <span
          className={`absolute -bottom-1 -right-1 ${s.dot} rounded-full font-bold flex items-center justify-center text-white shadow-md z-10`}
          style={{ background: "linear-gradient(135deg,#7c3aed,#a855f7)", boxShadow: "0 0 5px rgba(168,85,247,0.5)" }}
        >
          {elixir}
        </span>
      )}

      {/* Level badge (for player's own cards) */}
      {userLevel != null && (
        <span className={`absolute -top-1 -left-1 bg-[#1c2128] border border-[#30363d] rounded px-0.5 ${s.lvl} font-bold leading-tight z-10 ${
          userLevel >= 14 ? "text-yellow-400" : userLevel >= 11 ? "text-green-400" : "text-slate-400"
        }`}>
          {userLevel}
        </span>
      )}

      {/* Hover tooltip */}
      {showTooltip && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[#1c2128] border border-[#30363d] rounded text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-lg">
          {name}{elixir != null ? ` · ${elixir}💧` : ""}
        </div>
      )}
    </div>
  );
}

interface DeckRowProps {
  cards: { id: string; name: string; elixir: number; icon_url: string; user_level?: number }[];
  size?: "sm" | "md" | "lg";
}

export function DeckRow({ cards, size = "md" }: DeckRowProps) {
  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      {cards.map(card => (
        <CardImage
          key={card.id}
          iconUrl={card.icon_url}
          name={card.name}
          elixir={card.elixir}
          size={size}
          userLevel={card.user_level}
        />
      ))}
    </div>
  );
}
