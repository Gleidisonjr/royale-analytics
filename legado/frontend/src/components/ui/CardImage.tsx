interface CardImageProps {
  iconUrl: string;
  name: string;
  elixir?: number;
  size?: "sm" | "md" | "lg";
  userLevel?: number;
  showTooltip?: boolean;
}

const SIZE = {
  sm: { img: "w-9 h-9",   dot: "w-4 h-4 text-[9px]",  lvl: "text-[8px]"  },
  md: { img: "w-12 h-12", dot: "w-5 h-5 text-[10px]", lvl: "text-[9px]"  },
  lg: { img: "w-16 h-16", dot: "w-5 h-5 text-[10px]", lvl: "text-[10px]" },
};

function levelColor(level: number) {
  if (level >= 14) return { text: "var(--gold)", bg: "var(--gold-light)", border: "rgba(217,119,6,0.3)" };
  if (level >= 11) return { text: "var(--blue)", bg: "var(--blue-light)", border: "rgba(37,99,235,0.3)" };
  return { text: "var(--text-2)", bg: "var(--surface-2)", border: "var(--border)" };
}

export function CardImage({ iconUrl, name, elixir, size = "md", userLevel, showTooltip = true }: CardImageProps) {
  const s = SIZE[size];
  return (
    <div className={`relative group flex-shrink-0 ${s.img}`}>
      {iconUrl ? (
        <img src={iconUrl} alt={name} className="w-full h-full object-contain drop-shadow-sm rounded" />
      ) : (
        <div
          className="w-full h-full rounded flex items-center justify-center text-[9px] font-semibold"
          style={{ background: "var(--surface-3)", color: "var(--text-3)" }}
        >
          {name.slice(0, 3)}
        </div>
      )}

      {/* Elixir badge */}
      {elixir != null && elixir > 0 && (
        <span
          className={`absolute -bottom-1 -right-1 ${s.dot} rounded-full font-bold flex items-center justify-center text-white shadow-sm z-10`}
          style={{ background: "var(--elixir)" }}
        >
          {elixir}
        </span>
      )}

      {/* Level badge */}
      {userLevel != null && (() => {
        const c = levelColor(userLevel);
        return (
          <span
            className={`absolute -top-1 -left-1 rounded px-0.5 ${s.lvl} font-bold leading-tight z-10`}
            style={{ color: c.text, background: c.bg, border: `1px solid ${c.border}` }}
          >
            {userLevel}
          </span>
        );
      })()}

      {/* Hover tooltip */}
      {showTooltip && (
        <div
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-lg font-medium"
          style={{ background: "var(--text-1)", color: "#fff" }}
        >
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
