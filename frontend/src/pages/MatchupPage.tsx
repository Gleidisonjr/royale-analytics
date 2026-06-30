import { useState, useMemo, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords, X, ArrowLeftRight } from "lucide-react";
import { matchupApi, type MatchupCard } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";

// ─── Assets ───────────────────────────────────────────────────────────────────

const ELIXIR_ICON = "https://raw.githubusercontent.com/RoyaleAPI/cr-api-assets/master/badges/Elixir_01.png";

// ─── Rarity config ────────────────────────────────────────────────────────────

type RarityFilter = "all" | "common" | "rare" | "epic" | "legendary" | "champion" | "evolution" | "hero";

const RARITY_TABS: { id: RarityFilter; label: string; color: string; activeBg: string }[] = [
  { id: "all",       label: "Todas",    color: "#64748b", activeBg: "#334155" },
  { id: "common",    label: "Comum",    color: "#94a3b8", activeBg: "#64748b" },
  { id: "rare",      label: "Rara",     color: "#f97316", activeBg: "#ea580c" },
  { id: "epic",      label: "Épica",    color: "#7c3aed", activeBg: "#6d28d9" },
  { id: "legendary", label: "Lendária", color: "#f59e0b", activeBg: "#d97706" },
  { id: "champion",  label: "Campeão",  color: "#06b6d4", activeBg: "#0891b2" },
  { id: "evolution", label: "EVO",      color: "#8b5cf6", activeBg: "linear-gradient(135deg,#7c3aed,#f59e0b)" },
  { id: "hero",      label: "HERO",     color: "#06b6d4", activeBg: "linear-gradient(135deg,#06b6d4,#0ea5e9)" },
];

const RARITY_BORDER: Record<string, string> = {
  common:    "#94a3b8",
  rare:      "#f97316",
  epic:      "#7c3aed",
  legendary: "#f59e0b",
  champion:  "#06b6d4",
};

const RARITY_GLOW: Record<string, string> = {
  common:    "0 0 6px rgba(148,163,184,0.3)",
  rare:      "0 0 10px rgba(249,115,22,0.4)",
  epic:      "0 0 10px rgba(124,58,237,0.4)",
  legendary: "0 0 14px rgba(245,158,11,0.5)",
  champion:  "0 0 14px rgba(6,182,212,0.5)",
};

// Dark card backgrounds per rarity (like the CR in-game card colors)
const CARD_BG: Record<string, string> = {
  common:    "linear-gradient(160deg, #2d3748, #1a202c)",
  rare:      "linear-gradient(160deg, #2d1f0a, #1a1206)",
  epic:      "linear-gradient(160deg, #1e1040, #120a28)",
  legendary: "linear-gradient(160deg, #2d2000, #1a1200)",
  champion:  "linear-gradient(160deg, #041e2e, #021018)",
};

const TROPHY_RANGES = ["<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"];

// ─── Win rate coloring ────────────────────────────────────────────────────────

function wrColor(wr: number | null): string {
  if (wr === null) return "var(--border)";
  const t = Math.max(0, Math.min(1, (wr - 0.40) / 0.20));
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(254+(241-254)*s)},${Math.round(202+(245-202)*s)},${Math.round(202+(249-202)*s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(241+(167-241)*s)},${Math.round(245+(243-245)*s)},${Math.round(249+(208-249)*s)})`;
}

// ─── Deck helpers ─────────────────────────────────────────────────────────────

type Deck = (MatchupCard | null)[];
const EMPTY_DECK: Deck = Array(8).fill(null);

function deckAvgElixir(deck: Deck): string {
  const f = deck.filter(Boolean) as MatchupCard[];
  if (!f.length) return "—";
  return (f.reduce((s, c) => s + c.elixir, 0) / f.length).toFixed(1);
}
function deckAdd(deck: Deck, card: MatchupCard): Deck {
  if (deck.some(c => c?.id === card.id)) return deck;
  const i = deck.findIndex(c => c === null);
  if (i === -1) return deck;
  const n = [...deck]; n[i] = card; return n;
}
function deckRemoveAt(deck: Deck, idx: number): Deck {
  const n = [...deck]; n[idx] = null; return n;
}
function deckRemoveId(deck: Deck, id: string): Deck {
  return deck.map(c => c?.id === id ? null : c);
}
function deckSetSlot(deck: Deck, slotIdx: number, card: MatchupCard): Deck {
  if (deck.some((c, i) => i !== slotIdx && c?.id === card.id)) return deck;
  const n = [...deck]; n[slotIdx] = card; return n;
}

// ─── Elixir badge ─────────────────────────────────────────────────────────────

function ElixirBadge({ cost, size = "sm" }: { cost: number; size?: "sm" | "md" }) {
  const px = size === "md" ? 20 : 16;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 1,
      background: "rgba(88,24,186,0.92)", color: "#fff",
      borderRadius: 999, padding: size === "md" ? "2px 6px 2px 4px" : "1px 5px 1px 3px",
      fontSize: size === "md" ? 11 : 9, fontWeight: 900,
      border: "1.5px solid rgba(255,255,255,0.2)",
      boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
    }}>
      <img src={ELIXIR_ICON} alt="elixir" style={{ width: px - 6, height: px - 6, objectFit: "contain" }} />
      {cost}
    </span>
  );
}

// ─── DeckSlot ─────────────────────────────────────────────────────────────────

function DeckSlot({ card, isOver, onRemove, onDragOver, onDragLeave, onDrop }: {
  card: MatchupCard | null;
  isOver: boolean;
  onRemove: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  const rarity = card?.rarity ?? "common";
  const border = isOver ? "#7c3aed" : card ? (RARITY_BORDER[rarity] || "#94a3b8") : "#334155";
  const glow   = isOver ? "0 0 0 3px rgba(124,58,237,0.25)" : card ? (RARITY_GLOW[rarity] || "none") : "none";

  return (
    <div
      className="relative overflow-hidden transition-all duration-100 cursor-pointer"
      style={{
        width: 76, height: 96,
        borderRadius: 10,
        border: `2px solid ${border}`,
        background: card
          ? (CARD_BG[rarity] || "linear-gradient(160deg,#2d3748,#1a202c)")
          : (isOver ? "rgba(124,58,237,0.12)" : "#1e293b"),
        boxShadow: glow,
        flexShrink: 0,
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={() => card && onRemove()}
    >
      {card ? (
        <>
          <img
            src={card.icon_url} alt={card.name}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ transform: "scale(1.45)", transformOrigin: "center 40%" }}
            draggable={false}
            onError={e => { (e.target as HTMLImageElement).style.opacity = "0"; }}
          />
          {/* Name plate — thin gradient overlay at bottom */}
          <div className="absolute bottom-0 left-0 right-0 flex items-center justify-center"
            style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)", padding: "10px 3px 3px" }}>
            <p className="text-[7px] font-bold text-white text-center leading-tight truncate px-1 w-full">
              {card.is_heroic
                ? card.name.replace(" (Hero)", "")
                : card.is_evolution
                ? card.name.replace(" (Evo)", "")
                : card.name}
            </p>
          </div>
          {/* Elixir badge */}
          <div className="absolute top-0.5 left-0.5">
            <ElixirBadge cost={card.elixir} />
          </div>
          {/* EVO badge */}
          {card.is_evolution && (
            <div className="absolute top-0.5 right-0.5 text-white font-black leading-none"
              style={{ background: "linear-gradient(135deg,#7c3aed,#f59e0b)", borderRadius: 3, padding: "1px 3px", fontSize: 6, letterSpacing: "0.3px" }}>
              EVO
            </div>
          )}
          {/* HERO badge */}
          {card.is_heroic && (
            <div className="absolute top-0.5 right-0.5 text-white font-black leading-none"
              style={{ background: "linear-gradient(135deg,#06b6d4,#0ea5e9)", borderRadius: 3, padding: "1px 3px", fontSize: 6, letterSpacing: "0.3px" }}>
              HERO
            </div>
          )}
          {/* Remove overlay */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity duration-150"
            style={{ background: "rgba(0,0,0,0.55)", borderRadius: 8 }}>
            <X size={18} color="#fff" strokeWidth={2.5} />
          </div>
        </>
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M9 3.5v11M3.5 9h11" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

// ─── DeckPanel ────────────────────────────────────────────────────────────────

function DeckPanel({ label, deck, accentColor, isActive, onActivate, onRemove, onDropArea, onDropSlot, isDraggingAny }: {
  label: string; deck: Deck; accentColor: string; isActive: boolean;
  onActivate: () => void; onRemove: (idx: number) => void;
  onDropArea: (e: React.DragEvent) => void;
  onDropSlot: (idx: number, e: React.DragEvent) => void;
  isDraggingAny: boolean;
}) {
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const counterRef = useRef(0);
  const [areaOver, setAreaOver] = useState(false);

  const filled = deck.filter(Boolean).length;
  const avg    = deckAvgElixir(deck);

  const onAreaEnter  = useCallback(() => { counterRef.current++; setAreaOver(true); }, []);
  const onAreaLeave  = useCallback(() => { counterRef.current--; if (counterRef.current <= 0) { counterRef.current = 0; setAreaOver(false); setHoverSlot(null); } }, []);
  const onAreaDrop   = useCallback((e: React.DragEvent) => { e.preventDefault(); counterRef.current = 0; setAreaOver(false); setHoverSlot(null); onDropArea(e); }, [onDropArea]);

  const showDropHint = isDraggingAny && areaOver;

  return (
    <div
      className="flex-1 rounded-2xl p-4 transition-all duration-150"
      style={{
        background: isActive ? "#fff" : "#fafafa",
        border: `1.5px solid ${showDropHint ? accentColor : isActive ? accentColor + "88" : "var(--border)"}`,
        boxShadow: showDropHint ? `0 0 0 3px ${accentColor}22, 0 4px 16px rgba(0,0,0,0.05)` : isActive ? `0 0 0 2px ${accentColor}18` : "none",
        cursor: "default",
      }}
      onDragEnter={onAreaEnter}
      onDragLeave={onAreaLeave}
      onDragOver={e => e.preventDefault()}
      onDrop={onAreaDrop}
      onClick={onActivate}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: accentColor }} />
          <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: accentColor }}>{label}</span>
          {isActive && (
            <span className="text-[8px] px-1.5 py-0.5 rounded-full font-semibold" style={{ background: accentColor + "18", color: accentColor }}>ativo</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <img src={ELIXIR_ICON} alt="elixir" style={{ width: 13, height: 13, objectFit: "contain" }} />
          <span className="text-[13px] font-bold tabular-nums" style={{ color: "var(--text-1)" }}>{avg}</span>
          <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{filled}/8</span>
        </div>
      </div>

      {/* Slots 4×2 */}
      <div className="grid grid-cols-4 gap-1.5">
        {deck.map((card, idx) => (
          <DeckSlot
            key={idx} card={card} isOver={hoverSlot === idx}
            onRemove={() => onRemove(idx)}
            onDragOver={e => { e.preventDefault(); e.stopPropagation(); setHoverSlot(idx); }}
            onDragLeave={e => { e.stopPropagation(); setHoverSlot(null); }}
            onDrop={e => { e.preventDefault(); e.stopPropagation(); setHoverSlot(null); setAreaOver(false); counterRef.current = 0; onDropSlot(idx, e); }}
          />
        ))}
      </div>

      {showDropHint && (
        <p className="text-[11px] text-center mt-2.5 font-semibold" style={{ color: accentColor }}>
          ↓ Solte aqui para adicionar
        </p>
      )}
      {filled === 8 && !isDraggingAny && (
        <p className="text-[10px] text-center mt-2" style={{ color: accentColor }}>✓ Deck completo</p>
      )}
    </div>
  );
}

// ─── WR Pill ─────────────────────────────────────────────────────────────────

function WrPill({ wr, label }: { wr: number; label: string }) {
  const isWin = wr >= 0.5;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[8px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>{label}</span>
      <span className="text-[22px] font-black tabular-nums leading-none" style={{ color: isWin ? "#10b981" : "#ef4444" }}>
        {(wr * 100).toFixed(1)}%
      </span>
      <span className="text-[10px] font-bold" style={{ color: isWin ? "#10b981" : "#ef4444" }}>
        {isWin ? "▲ vantagem" : "▼ desvantagem"}
      </span>
    </div>
  );
}

// ─── Gallery Card ─────────────────────────────────────────────────────────────

function GalleryCard({ card, inA, inB, hasVariants, onDragStart, onDragEnd, onClick }: {
  card: MatchupCard; inA: boolean; inB: boolean; hasVariants?: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onClick: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const rarity = card.rarity;
  const border = RARITY_BORDER[rarity] || "#94a3b8";
  const inAny  = inA || inB;

  return (
    <div
      draggable
      onDragStart={e => { setDragging(true); onDragStart(e); }}
      onDragEnd={() => { setDragging(false); onDragEnd(); }}
      onClick={onClick}
      className="relative overflow-hidden select-none transition-all duration-100 group"
      style={{
        borderRadius: 10,
        border: `2px solid ${inAny ? border : "transparent"}`,
        background: CARD_BG[rarity] || "linear-gradient(160deg,#2d3748,#1a202c)",
        opacity: dragging ? 0.35 : inAny ? 0.65 : 1,
        boxShadow: inAny ? RARITY_GLOW[rarity] || "none" : "0 1px 3px rgba(0,0,0,0.2)",
        cursor: "grab",
        transform: dragging ? "scale(0.95)" : "scale(1)",
      }}
    >
      {/* Art area — portrait */}
      <div className="relative" style={{ paddingTop: "115%" }}>
        <img
          src={card.icon_url} alt={card.name}
          className="absolute inset-0 w-full h-full object-cover"
          style={{ transform: "scale(1.35)", transformOrigin: "center 35%" }}
          loading="lazy"
          draggable={false}
          onError={e => { (e.target as HTMLImageElement).style.opacity = "0"; }}
        />

        {/* Elixir top-left */}
        <div className="absolute top-1 left-1">
          <ElixirBadge cost={card.elixir} />
        </div>

        {/* EVO badge top-right */}
        {card.is_evolution && (
          <div className="absolute top-1 right-1 text-white font-black"
            style={{ background: "linear-gradient(135deg,#7c3aed,#f59e0b)", borderRadius: 4, padding: "1px 4px", fontSize: 7, letterSpacing: "0.4px" }}>
            EVO
          </div>
        )}

        {/* Hero badge */}
        {card.is_heroic && (
          <div className="absolute top-1 right-1 text-white font-black"
            style={{ background: "linear-gradient(135deg,#06b6d4,#0ea5e9)", borderRadius: 4, padding: "1px 4px", fontSize: 7, letterSpacing: "0.4px" }}>
            HERO
          </div>
        )}

        {/* Champion badge */}
        {rarity === "champion" && !card.is_evolution && !card.is_heroic && (
          <div className="absolute top-1 right-1 text-white font-black"
            style={{ background: "linear-gradient(135deg,#06b6d4,#0284c7)", borderRadius: 4, padding: "1px 3px", fontSize: 6, letterSpacing: "0.4px" }}>
            ★
          </div>
        )}

        {/* Variant indicator — only show when not in any deck */}
        {hasVariants && !inA && !inB && (
          <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black"
            style={{ background: "rgba(0,0,0,0.6)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" }}>+</div>
        )}

        {/* Deck A/B indicators */}
        {inA && (
          <div className="absolute bottom-1 left-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black"
            style={{ background: "#10b981", color: "#fff" }}>A</div>
        )}
        {inB && (
          <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black"
            style={{ background: "#f59e0b", color: "#fff" }}>B</div>
        )}
      </div>

      {/* Name plate */}
      <div style={{ background: "rgba(0,0,0,0.65)", padding: "3px 4px 4px" }}>
        <p className="text-[8px] font-bold text-white text-center leading-tight truncate">
          {card.is_evolution
            ? card.name.replace(" (Evo)", "")
            : card.name}
        </p>
        {/* Rarity strip */}
        <div style={{ height: 2, borderRadius: 1, marginTop: 2, background: border }} />
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

function VersionPicker({ base, variants, onSelect, onClose }: {
  base: MatchupCard;
  variants: MatchupCard[];
  onSelect: (card: MatchupCard) => void;
  onClose: () => void;
}) {
  const all = [base, ...variants];
  const label = (c: MatchupCard) =>
    c.is_evolution ? "EVO" : c.is_heroic ? "HERO" : "Normal";
  const badgeBg = (c: MatchupCard) =>
    c.is_evolution ? "linear-gradient(135deg,#7c3aed,#f59e0b)"
    : c.is_heroic   ? "linear-gradient(135deg,#06b6d4,#0ea5e9)"
    : "rgba(255,255,255,0.15)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}
      onClick={onClose}
    >
      <div
        className="rounded-2xl shadow-2xl"
        style={{ background: "#fff", border: "1px solid var(--border)", padding: "20px 24px", minWidth: 260 }}
        onClick={e => e.stopPropagation()}
      >
        <p className="text-[13px] font-bold mb-1" style={{ color: "var(--text-1)" }}>
          {base.name.replace(/ \(.*\)/, "")}
        </p>
        <p className="text-[11px] mb-4" style={{ color: "var(--text-3)" }}>Escolha a versão</p>
        <div className="flex gap-3 justify-center">
          {all.map(v => (
            <button
              key={v.id}
              onClick={() => { onSelect(v); onClose(); }}
              className="flex flex-col items-center gap-1.5 rounded-xl transition-all hover:scale-105 active:scale-95"
              style={{ background: CARD_BG[v.rarity] || "#1e293b", padding: "10px 8px 8px", width: 80, border: `2px solid ${RARITY_BORDER[v.rarity] || "#475569"}` }}
            >
              <img src={v.icon_url} alt={v.name} style={{ width: 52, height: 62, objectFit: "contain" }} />
              <span className="text-[9px] font-black text-white rounded px-1.5 py-0.5"
                style={{ background: badgeBg(v) }}>
                {label(v)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MatchupPage() {
  const [deckA, setDeckA] = useState<Deck>([...EMPTY_DECK]);
  const [deckB, setDeckB] = useState<Deck>([...EMPTY_DECK]);
  const [activeTarget, setActiveTarget] = useState<"A" | "B">("A");
  const [isDraggingAny, setIsDraggingAny] = useState(false);
  const [dragCardId, setDragCardId]       = useState<string | null>(null);
  const [rarityFilter, setRarityFilter]   = useState<RarityFilter>("all");
  const [search, setSearch]               = useState("");
  const [trophyRange, setTrophyRange]     = useState<string | null>(null);
  const [picker, setPicker]               = useState<{ base: MatchupCard; variants: MatchupCard[] } | null>(null);

  // ── Data ──────────────────────────────────────────────────────────────────

  const { data: cardsData, isLoading: loadingCards } = useQuery({
    queryKey: ["matchup-cards"],
    queryFn:  matchupApi.cards,
    staleTime: Infinity,
  });
  const allCards = cardsData?.cards ?? [];

  const cardMap = useMemo(() => {
    const m = new Map<string, MatchupCard>();
    for (const c of allCards) m.set(c.id, c);
    return m;
  }, [allCards]);

  // base card id → [evo, hero, ...] variants
  const variantMap = useMemo(() => {
    const m = new Map<string, MatchupCard[]>();
    for (const c of allCards) {
      if (c.is_evolution || c.is_heroic) {
        const bid = c.base_id!;
        if (!m.has(bid)) m.set(bid, []);
        m.get(bid)!.push(c);
      }
    }
    return m;
  }, [allCards]);

  const deckAIds = useMemo(() => new Set(deckA.filter(Boolean).map(c => c!.id)), [deckA]);
  const deckBIds = useMemo(() => new Set(deckB.filter(Boolean).map(c => c!.id)), [deckB]);

  // ── Filtered gallery ──────────────────────────────────────────────────────

  const filtered = useMemo(() => allCards.filter(c => {
    if (rarityFilter === "evolution" && !c.is_evolution) return false;
    if (rarityFilter === "hero"      && !c.is_heroic)    return false;
    if (rarityFilter !== "all" && rarityFilter !== "evolution" && rarityFilter !== "hero" && c.rarity !== rarityFilter) return false;
    if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [allCards, rarityFilter, search]);

  // ── Compare query — use base_id for evo cards ────────────────────────────

  const myIds  = useMemo(() => deckA.filter(Boolean).map(c => c!.base_id || c!.id), [deckA]);
  const oppIds = useMemo(() => deckB.filter(Boolean).map(c => c!.base_id || c!.id), [deckB]);
  const hasDecks = myIds.length > 0 && oppIds.length > 0;

  const { data: compareData, isFetching } = useQuery({
    queryKey: ["matchup-compare", myIds, oppIds, trophyRange],
    queryFn:  () => matchupApi.compare(myIds, oppIds, trophyRange ? { trophy_range: trophyRange } : undefined),
    enabled:  hasDecks,
    staleTime: 60_000,
  });

  const pairLookup = useMemo(() => {
    const m = new Map<string, { wr: number | null; enc: number }>();
    for (const p of compareData?.pairs ?? [])
      m.set(`${p.my_card}|${p.opp_card}`, { wr: p.win_rate, enc: p.encounters });
    return m;
  }, [compareData]);

  // ── Drag ──────────────────────────────────────────────────────────────────

  function handleDragStart(card: MatchupCard, e: React.DragEvent) {
    e.dataTransfer.setData("cardId", card.id);
    e.dataTransfer.effectAllowed = "copy";
    setDragCardId(card.id);
    setIsDraggingAny(true);
  }
  function handleDragEnd() { setDragCardId(null); setIsDraggingAny(false); }

  function getDropCard(e: React.DragEvent) {
    const id = e.dataTransfer.getData("cardId") || dragCardId;
    return id ? (cardMap.get(id) ?? null) : null;
  }
  function onDropArea(deck: "A" | "B", e: React.DragEvent) {
    e.preventDefault();
    const c = getDropCard(e);
    if (c) (deck === "A" ? setDeckA : setDeckB)(d => deckAdd(d, c));
    setIsDraggingAny(false); setDragCardId(null);
  }
  function onDropSlot(deck: "A" | "B", idx: number, e: React.DragEvent) {
    e.preventDefault();
    const c = getDropCard(e);
    if (c) (deck === "A" ? setDeckA : setDeckB)(d => deckSetSlot(d, idx, c));
    setIsDraggingAny(false); setDragCardId(null);
  }

  // ── Click ─────────────────────────────────────────────────────────────────

  function handleCardClick(card: MatchupCard) {
    // Base card with variants → show version picker (unless already in a deck)
    const ids = activeTarget === "A" ? deckAIds : deckBIds;
    const inAny = deckAIds.has(card.id) || deckBIds.has(card.id);
    if (!card.is_evolution && !card.is_heroic && variantMap.has(card.id) && !inAny) {
      setPicker({ base: card, variants: variantMap.get(card.id)! });
      return;
    }
    const set = activeTarget === "A" ? setDeckA : setDeckB;
    set(d => ids.has(card.id) ? deckRemoveId(d, card.id) : deckAdd(d, card));
  }

  // ─────────────────────────────────────────────────────────────────────────

  const wr = compareData?.expected_wr ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Análise de Matchup"
        description="Monte dois decks arrastando cartas e veja o win rate esperado de cada confronto."
      />

      {/* ── Deck Builder ──────────────────────────────────────────────────── */}
      <div className="flex gap-2 items-stretch">
        <DeckPanel
          label="Meu Deck" deck={deckA} accentColor="#10b981"
          isActive={activeTarget === "A"} onActivate={() => setActiveTarget("A")}
          onRemove={idx => setDeckA(d => deckRemoveAt(d, idx))}
          onDropArea={e => onDropArea("A", e)}
          onDropSlot={(idx, e) => onDropSlot("A", idx, e)}
          isDraggingAny={isDraggingAny}
        />

        {/* ── VS Column with WR ─────────────────────────────────────── */}
        <div className="flex flex-col items-center justify-center gap-3 flex-shrink-0 px-1">
          {wr !== null && !isFetching ? (
            <>
              <WrPill wr={wr} label="Deck A" />
              <div className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: "var(--surface-2)", border: "1.5px solid var(--border)" }}>
                <Swords size={13} style={{ color: "var(--text-3)" }} strokeWidth={2} />
              </div>
              <WrPill wr={1 - wr} label="Deck B" />
            </>
          ) : isFetching ? (
            <>
              <div className="w-5 h-5 border-2 rounded-full animate-spin"
                style={{ borderColor: "var(--purple)", borderTopColor: "transparent" }} />
              <div className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: "var(--surface-2)", border: "1.5px solid var(--border)" }}>
                <Swords size={13} style={{ color: "var(--text-3)" }} />
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="w-9 h-9 rounded-full flex items-center justify-center"
                style={{ background: "var(--surface-2)", border: "1.5px solid var(--border)" }}>
                <Swords size={16} style={{ color: "var(--text-3)" }} strokeWidth={2} />
              </div>
              <span className="text-[9px] text-center" style={{ color: "var(--text-3)", maxWidth: 60 }}>
                adicione cartas para ver o WR
              </span>
            </div>
          )}

          {/* Swap button */}
          <button
            onClick={() => { const t = [...deckA]; setDeckA([...deckB]); setDeckB(t); }}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-all"
            style={{ color: "var(--text-3)", border: "1px solid var(--border)", background: "#fff" }}
            title="Trocar decks"
          >
            <ArrowLeftRight size={10} />
          </button>
        </div>

        <DeckPanel
          label="Adversário" deck={deckB} accentColor="#f59e0b"
          isActive={activeTarget === "B"} onActivate={() => setActiveTarget("B")}
          onRemove={idx => setDeckB(d => deckRemoveAt(d, idx))}
          onDropArea={e => onDropArea("B", e)}
          onDropSlot={(idx, e) => onDropSlot("B", idx, e)}
          isDraggingAny={isDraggingAny}
        />
      </div>

      {/* ── Controls ──────────────────────────────────────────────────────── */}
      <div className="rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
        style={{ background: "#fff", border: "1px solid var(--border)" }}>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-3)" }}>
            Clique →
          </span>
          {(["A", "B"] as const).map(t => (
            <button key={t} onClick={e => { e.stopPropagation(); setActiveTarget(t); }}
              className="px-3.5 py-1.5 rounded-lg text-[12px] font-bold transition-all"
              style={activeTarget === t
                ? { background: t === "A" ? "#10b981" : "#f59e0b", color: "#fff" }
                : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}>
              Deck {t}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          <button onClick={() => setDeckA([...EMPTY_DECK])}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium"
            style={{ color: "#dc2626", border: "1px solid #fecaca" }}>Limpar A</button>
          <button onClick={() => setDeckB([...EMPTY_DECK])}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium"
            style={{ color: "#dc2626", border: "1px solid #fecaca" }}>Limpar B</button>
        </div>
      </div>

      {/* ── Trophy range ──────────────────────────────────────────────────── */}
      <div className="card py-3 flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-3)" }}>
          Troféus
        </span>
        {([null, ...TROPHY_RANGES] as (string | null)[]).map(r => (
          <button key={r ?? "all"} onClick={() => setTrophyRange(r)}
            className="px-3 py-1 rounded text-[12px] font-medium transition-all"
            style={trophyRange === r
              ? { background: "var(--purple)", color: "#fff" }
              : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}>
            {r ?? "Todos"}
          </button>
        ))}
      </div>

      {/* ── Card Gallery ──────────────────────────────────────────────────── */}
      <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
        {/* Filter bar */}
        <div className="px-4 pt-4 pb-3 space-y-2.5" style={{ background: "#fff", borderBottom: "1px solid var(--border)" }}>
          {/* Rarity tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {RARITY_TABS.map(r => {
              const active = rarityFilter === r.id;
              return (
                <button key={r.id} onClick={() => setRarityFilter(r.id)}
                  className="px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-all"
                  style={active
                    ? { background: r.id === "evolution" ? "linear-gradient(135deg,#7c3aed,#f59e0b)" : r.activeBg, color: "#fff", boxShadow: `0 2px 8px ${r.color}55` }
                    : { background: "var(--surface-2)", color: r.color }}>
                  {r.label}
                </button>
              );
            })}
            <span className="ml-auto text-[11px]" style={{ color: "var(--text-3)" }}>
              {filtered.length} cartas
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-3)" }} />
            <input
              type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar carta..."
              className="w-full pl-8 pr-8 py-2 rounded-xl text-[13px] outline-none"
              style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-1)" }}
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-3)" }}>
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Cards grid */}
        <div className="p-3 overflow-y-auto" style={{ maxHeight: "52vh", background: "#f1f5f9" }}>
          {loadingCards ? (
            <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(76px,1fr))" }}>
              {Array.from({ length: 24 }).map((_, i) => (
                <div key={i} style={{ paddingTop: "138%", background: "#1e293b", borderRadius: 10, animation: "pulse 1.5s infinite" }} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center py-10 text-[13px]" style={{ color: "#475569" }}>Nenhuma carta encontrada</p>
          ) : (
            <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(76px,1fr))" }}>
              {filtered.map(card => (
                <GalleryCard
                  key={card.id} card={card}
                  inA={deckAIds.has(card.id)} inB={deckBIds.has(card.id)}
                  hasVariants={!card.is_evolution && !card.is_heroic && variantMap.has(card.id)}
                  onDragStart={e => handleDragStart(card, e)}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleCardClick(card)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Pair Matrix ───────────────────────────────────────────────────── */}
      {hasDecks && compareData && (
        <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
          <div className="px-4 py-3 flex items-center gap-3 flex-wrap" style={{ borderBottom: "1px solid var(--border)" }}>
            <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
              Linhas: Deck A &nbsp;·&nbsp; Colunas: Deck B &nbsp;·&nbsp; Win rate de cada carta do Deck A vs Deck B
            </p>
            {compareData.total_encounters > 0 && (
              <span className="ml-auto text-[11px] tabular-nums" style={{ color: "var(--text-3)" }}>
                {compareData.total_encounters.toLocaleString("pt-BR")} batalhas
              </span>
            )}
          </div>
          <div className="overflow-x-auto p-4">
            <table style={{ borderCollapse: "separate", borderSpacing: 3 }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 130 }} />
                  {deckB.filter(Boolean).map(c => (
                    <th key={c!.id} className="pb-2" style={{ width: 64 }}>
                      <div className="flex flex-col items-center gap-0.5">
                        {c!.icon_url && <img src={c!.icon_url} alt="" className="w-7 h-7 object-contain" />}
                        <span className="block truncate text-[9px] text-center" style={{ maxWidth: 56, color: "var(--text-2)" }}>{c!.name.replace(" (Evo)", " Evo")}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {deckA.filter(Boolean).map(myCard => (
                  <tr key={myCard!.id}>
                    <td className="pr-3 pb-0.5">
                      <div className="flex items-center gap-1.5">
                        {myCard!.icon_url && <img src={myCard!.icon_url} alt="" className="w-5 h-5 object-contain flex-shrink-0" />}
                        <span className="text-[11px] truncate" style={{ color: "var(--text-1)", maxWidth: 100 }}>
                          {myCard!.name.replace(" (Evo)", " Evo")}
                        </span>
                      </div>
                    </td>
                    {deckB.filter(Boolean).map(oppCard => {
                      const mId = myCard!.base_id  || myCard!.id;
                      const oId = oppCard!.base_id || oppCard!.id;
                      const same = mId === oId;
                      const pair = same ? null : pairLookup.get(`${mId}|${oId}`);
                      const wrv  = pair?.wr ?? null;
                      return (
                        <td key={oppCard!.id}>
                          <div
                            title={same ? "Mesma carta" : wrv != null ? `${(wrv * 100).toFixed(1)}% — ${pair!.enc.toLocaleString("pt-BR")} batalhas` : "Sem dados"}
                            style={{
                              width: 60, height: 36, borderRadius: 4, display: "flex",
                              alignItems: "center", justifyContent: "center",
                              fontWeight: 600, fontSize: 11, color: "var(--text-1)",
                              background: same ? "var(--surface-2)" : wrColor(wrv),
                              opacity: isFetching ? 0.5 : 1, transition: "opacity .15s",
                            }}>
                            {!same && wrv != null ? `${(wrv * 100).toFixed(0)}%` : ""}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Legend */}
          <div className="px-4 pb-3 flex items-center gap-4 flex-wrap">
            {([{ wrv: 0.57, label: "Vantagem" }, { wrv: 0.50, label: "Neutro" }, { wrv: 0.43, label: "Desvantagem" }] as const).map(({ wrv, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: wrColor(wrv) }} />
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasDecks && (
        <div className="card flex flex-col items-center gap-3 py-10" style={{ color: "var(--text-3)" }}>
          <Swords size={34} strokeWidth={1.2} style={{ opacity: 0.3 }} />
          <div className="text-center">
            <p className="text-[15px] font-semibold mb-1" style={{ color: "var(--text-2)" }}>Adicione cartas nos dois decks para ver os matchups</p>
            <p className="text-[12px]">Arraste da galeria ou clique · O Win Rate aparece entre os decks</p>
          </div>
        </div>
      )}

      {picker && (
        <VersionPicker
          base={picker.base}
          variants={picker.variants}
          onSelect={card => {
            const set = activeTarget === "A" ? setDeckA : setDeckB;
            set(d => deckAdd(d, card));
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}
