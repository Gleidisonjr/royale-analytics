import { useState, useMemo, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Swords, Zap, X, ArrowLeftRight } from "lucide-react";
import { matchupApi, type MatchupCard } from "../lib/api";
import { PageHeader } from "../components/ui/PageHeader";

// ─── Rarity config ────────────────────────────────────────────────────────────

type RarityKey = "all" | "common" | "rare" | "epic" | "legendary" | "champion";

const RARITY_TABS: { id: RarityKey; label: string; color: string; bg: string }[] = [
  { id: "all",       label: "Todas",    color: "#64748b", bg: "#f1f5f9" },
  { id: "common",    label: "Comum",    color: "#6b7280", bg: "#f3f4f6" },
  { id: "rare",      label: "Rara",     color: "#ea580c", bg: "#fff7ed" },
  { id: "epic",      label: "Épica",    color: "#7c3aed", bg: "#f5f3ff" },
  { id: "legendary", label: "Lendária", color: "#b45309", bg: "#fffbeb" },
  { id: "champion",  label: "Campeão",  color: "#0e7490", bg: "#ecfeff" },
];

const RARITY_BORDER: Record<string, string> = {
  common:    "#d1d5db",
  rare:      "#fdba74",
  epic:      "#c4b5fd",
  legendary: "#fcd34d",
  champion:  "#67e8f9",
};

const RARITY_GLOW: Record<string, string> = {
  common:    "none",
  rare:      "0 0 10px rgba(234,88,12,0.35)",
  epic:      "0 0 10px rgba(124,58,237,0.35)",
  legendary: "0 0 12px rgba(245,158,11,0.45)",
  champion:  "0 0 12px rgba(6,182,212,0.45)",
};

const RARITY_BADGE: Record<string, string> = {
  common:    "#9ca3af",
  rare:      "#f97316",
  epic:      "#7c3aed",
  legendary: "#f59e0b",
  champion:  "#06b6d4",
};

const TROPHY_RANGES = ["<3k", "3-5k", "5-7k", "7-9k", "9-12k", "12k+"];

// ─── Deck helpers ─────────────────────────────────────────────────────────────

type Deck = (MatchupCard | null)[];

const EMPTY_DECK: Deck = Array(8).fill(null);

function deckAvgElixir(deck: Deck): string {
  const filled = deck.filter(Boolean) as MatchupCard[];
  if (!filled.length) return "—";
  return (filled.reduce((s, c) => s + c.elixir, 0) / filled.length).toFixed(1);
}

function deckAddCard(deck: Deck, card: MatchupCard): Deck {
  if (deck.some(c => c?.id === card.id)) return deck;
  const idx = deck.findIndex(c => c === null);
  if (idx === -1) return deck;
  const next = [...deck];
  next[idx] = card;
  return next;
}

function deckRemoveAt(deck: Deck, idx: number): Deck {
  const next = [...deck];
  next[idx] = null;
  return next;
}

function deckRemoveCard(deck: Deck, id: string): Deck {
  return deck.map(c => (c?.id === id ? null : c));
}

function deckSetSlot(deck: Deck, slotIdx: number, card: MatchupCard): Deck {
  if (deck.some((c, i) => i !== slotIdx && c?.id === card.id)) return deck;
  const next = [...deck];
  next[slotIdx] = card;
  return next;
}

// ─── Win rate coloring ────────────────────────────────────────────────────────

function wrColor(wr: number | null): string {
  if (wr === null) return "var(--border)";
  const t = Math.max(0, Math.min(1, (wr - 0.40) / 0.20));
  if (t < 0.5) {
    const s = t * 2;
    return `rgb(${Math.round(254 + (241 - 254) * s)},${Math.round(202 + (245 - 202) * s)},${Math.round(202 + (249 - 202) * s)})`;
  }
  const s = (t - 0.5) * 2;
  return `rgb(${Math.round(241 + (167 - 241) * s)},${Math.round(245 + (243 - 245) * s)},${Math.round(249 + (208 - 249) * s)})`;
}

// ─── DeckSlot ─────────────────────────────────────────────────────────────────

function DeckSlot({
  card, isOver, onRemove, onDragOver, onDragLeave, onDrop,
}: {
  card: MatchupCard | null;
  isOver: boolean;
  onRemove: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  const border = isOver
    ? "var(--purple)"
    : card
    ? (RARITY_BORDER[card.rarity] || "#d1d5db")
    : "#e2e8f0";

  return (
    <div
      className="relative rounded-xl overflow-hidden transition-all duration-100"
      style={{
        width: 72,
        height: 88,
        background: isOver ? "rgba(124,58,237,0.06)" : card ? "#fff" : "var(--surface-2)",
        border: `2px solid ${border}`,
        boxShadow: isOver
          ? "0 0 0 3px rgba(124,58,237,0.18), 0 2px 8px rgba(0,0,0,0.08)"
          : card
          ? (RARITY_GLOW[card.rarity] || "none")
          : "none",
        cursor: card ? "pointer" : "default",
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
            src={card.icon_url}
            alt={card.name}
            className="w-full h-full object-contain p-1"
            draggable={false}
            style={{ imageRendering: "auto" }}
          />
          {/* Elixir badge */}
          <div
            className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold"
            style={{ background: "rgba(100,44,196,0.88)", color: "#fff", backdropFilter: "blur(2px)" }}
          >
            {card.elixir}
          </div>
          {/* Remove overlay */}
          <div
            className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity duration-150"
            style={{ background: "rgba(0,0,0,0.42)", borderRadius: 10 }}
          >
            <X size={20} color="#fff" strokeWidth={2.5} />
          </div>
        </>
      ) : (
        <div className="w-full h-full flex items-center justify-center" style={{ color: "#cbd5e1" }}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

// ─── DeckPanel ────────────────────────────────────────────────────────────────

function DeckPanel({
  label,
  deck,
  accentColor,
  isActive,
  onActivate,
  onRemove,
  onDropArea,
  onDropSlot,
  isDraggingAny,
}: {
  label: string;
  deck: Deck;
  accentColor: string;
  isActive: boolean;
  onActivate: () => void;
  onRemove: (idx: number) => void;
  onDropArea: (e: React.DragEvent) => void;
  onDropSlot: (idx: number, e: React.DragEvent) => void;
  isDraggingAny: boolean;
}) {
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const counterRef = useRef(0);
  const [areaOver, setAreaOver] = useState(false);

  const filled = deck.filter(Boolean).length;
  const avg = deckAvgElixir(deck);

  const handleAreaEnter = useCallback(() => {
    counterRef.current++;
    setAreaOver(true);
  }, []);

  const handleAreaLeave = useCallback(() => {
    counterRef.current--;
    if (counterRef.current <= 0) {
      counterRef.current = 0;
      setAreaOver(false);
      setHoverSlot(null);
    }
  }, []);

  const handleAreaDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    counterRef.current = 0;
    setAreaOver(false);
    setHoverSlot(null);
    onDropArea(e);
  }, [onDropArea]);

  return (
    <div
      className="flex-1 rounded-2xl p-4 transition-all duration-150"
      style={{
        background: "#fff",
        border: `1.5px solid ${areaOver && isDraggingAny ? accentColor : isActive ? accentColor + "80" : "var(--border)"}`,
        boxShadow: areaOver && isDraggingAny ? `0 0 0 3px ${accentColor}28, 0 4px 16px rgba(0,0,0,0.06)` : isActive ? `0 0 0 2px ${accentColor}28` : "none",
        cursor: "default",
      }}
      onDragEnter={handleAreaEnter}
      onDragLeave={handleAreaLeave}
      onDragOver={e => e.preventDefault()}
      onDrop={handleAreaDrop}
      onClick={onActivate}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: accentColor }} />
          <span className="text-[12px] font-bold uppercase tracking-widest" style={{ color: accentColor }}>
            {label}
          </span>
          {isActive && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold"
              style={{ background: accentColor + "18", color: accentColor }}>
              ativo
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Zap size={11} style={{ color: "#f59e0b" }} />
          <span className="text-[13px] font-semibold tabular-nums" style={{ color: "var(--text-1)" }}>
            {avg}
          </span>
          <span className="text-[11px]" style={{ color: "var(--text-3)" }}>
            {filled}/8
          </span>
        </div>
      </div>

      {/* Slots grid */}
      <div className="grid grid-cols-4 gap-1.5">
        {deck.map((card, idx) => (
          <DeckSlot
            key={idx}
            card={card}
            isOver={hoverSlot === idx}
            onRemove={() => onRemove(idx)}
            onDragOver={e => {
              e.preventDefault();
              e.stopPropagation();
              setHoverSlot(idx);
            }}
            onDragLeave={e => {
              e.stopPropagation();
              setHoverSlot(null);
            }}
            onDrop={e => {
              e.preventDefault();
              e.stopPropagation();
              setHoverSlot(null);
              setAreaOver(false);
              counterRef.current = 0;
              onDropSlot(idx, e);
            }}
          />
        ))}
      </div>

      {/* Drop hint when dragging */}
      {isDraggingAny && areaOver && (
        <p className="text-[11px] text-center mt-2 font-medium" style={{ color: accentColor }}>
          Solte para adicionar ao {label}
        </p>
      )}
      {filled === 8 && !isDraggingAny && (
        <p className="text-[10px] text-center mt-2 font-semibold" style={{ color: accentColor }}>
          ✓ Deck completo
        </p>
      )}
    </div>
  );
}

// ─── Gallery Card ─────────────────────────────────────────────────────────────

function GalleryCard({
  card,
  inA,
  inB,
  onDragStart,
  onDragEnd,
  onClick,
}: {
  card: MatchupCard;
  inA: boolean;
  inB: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onClick: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const inAny = inA || inB;
  const borderColor = RARITY_BORDER[card.rarity] || "#d1d5db";
  const rarityBadge = RARITY_BADGE[card.rarity] || "#9ca3af";

  return (
    <div
      draggable
      onDragStart={e => { setDragging(true); onDragStart(e); }}
      onDragEnd={() => { setDragging(false); onDragEnd(); }}
      onClick={onClick}
      className="relative rounded-xl overflow-hidden select-none transition-all duration-100"
      style={{
        border: `2px solid ${inAny ? borderColor : "transparent"}`,
        background: inAny ? "#fafafa" : "var(--surface-2)",
        opacity: dragging ? 0.4 : inAny ? 0.72 : 1,
        boxShadow: inAny ? (RARITY_GLOW[card.rarity] || "none") : "none",
        cursor: "grab",
        transform: dragging ? "scale(0.96)" : "scale(1)",
      }}
    >
      {/* Card art area — portrait ratio */}
      <div className="relative" style={{ paddingTop: "108%" }}>
        <img
          src={card.icon_url}
          alt={card.name}
          className="absolute inset-0 w-full h-full object-contain p-1.5"
          loading="lazy"
          draggable={false}
        />

        {/* Elixir badge top-left */}
        <span
          className="absolute top-1 left-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shadow-sm"
          style={{ background: "rgba(100,44,196,0.88)", color: "#fff", border: "1.5px solid rgba(255,255,255,0.25)" }}
        >
          {card.elixir}
        </span>

        {/* Deck A badge */}
        {inA && (
          <span className="absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black"
            style={{ background: "#10b981", color: "#fff" }}>A</span>
        )}
        {/* Deck B badge */}
        {inB && (
          <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black"
            style={{ background: "#f59e0b", color: "#fff" }}>B</span>
        )}

        {/* Rarity strip bottom */}
        <div
          className="absolute bottom-0 left-0 right-0 h-0.5"
          style={{ background: rarityBadge, opacity: 0.7 }}
        />
      </div>

      {/* Name */}
      <div className="px-1.5 pt-1 pb-1.5">
        <p className="text-[9px] font-semibold text-center leading-tight truncate"
          style={{ color: "var(--text-1)" }}>
          {card.name}
        </p>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function MatchupPage() {
  // Decks
  const [deckA, setDeckA] = useState<Deck>([...EMPTY_DECK]);
  const [deckB, setDeckB] = useState<Deck>([...EMPTY_DECK]);
  const [activeTarget, setActiveTarget] = useState<"A" | "B">("A");

  // Drag global state
  const [isDraggingAny, setIsDraggingAny] = useState(false);
  const [dragCardId, setDragCardId] = useState<string | null>(null);

  // Filters
  const [rarityFilter, setRarityFilter] = useState<RarityKey>("all");
  const [search, setSearch] = useState("");
  const [trophyRange, setTrophyRange] = useState<string | null>(null);

  // ── Cards data ────────────────────────────────────────────────────────────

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

  const deckAIds = useMemo(() => new Set(deckA.filter(Boolean).map(c => c!.id)), [deckA]);
  const deckBIds = useMemo(() => new Set(deckB.filter(Boolean).map(c => c!.id)), [deckB]);

  // ── Filtered gallery ──────────────────────────────────────────────────────

  const filtered = useMemo(() => {
    return allCards.filter(c => {
      if (rarityFilter !== "all" && c.rarity !== rarityFilter) return false;
      if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [allCards, rarityFilter, search]);

  // ── Compare query ─────────────────────────────────────────────────────────

  const myIds  = useMemo(() => deckA.filter(Boolean).map(c => c!.id), [deckA]);
  const oppIds = useMemo(() => deckB.filter(Boolean).map(c => c!.id), [deckB]);
  const hasDecks = myIds.length > 0 && oppIds.length > 0;

  const { data: compareData, isFetching } = useQuery({
    queryKey: ["matchup-compare", myIds, oppIds, trophyRange],
    queryFn:  () => matchupApi.compare(myIds, oppIds, trophyRange ? { trophy_range: trophyRange } : undefined),
    enabled:  hasDecks,
    staleTime: 60_000,
  });

  const pairLookup = useMemo(() => {
    const map = new Map<string, { wr: number | null; enc: number }>();
    for (const p of compareData?.pairs ?? []) {
      map.set(`${p.my_card}|${p.opp_card}`, { wr: p.win_rate, enc: p.encounters });
    }
    return map;
  }, [compareData]);

  // ── Drag handlers ─────────────────────────────────────────────────────────

  function handleDragStart(card: MatchupCard, e: React.DragEvent) {
    e.dataTransfer.setData("cardId", card.id);
    e.dataTransfer.effectAllowed = "copy";
    setDragCardId(card.id);
    setIsDraggingAny(true);
  }

  function handleDragEnd() {
    setDragCardId(null);
    setIsDraggingAny(false);
  }

  function getDropCard(e: React.DragEvent): MatchupCard | null {
    const id = e.dataTransfer.getData("cardId") || dragCardId;
    return id ? (cardMap.get(id) ?? null) : null;
  }

  function handleDropArea(deck: "A" | "B", e: React.DragEvent) {
    e.preventDefault();
    const card = getDropCard(e);
    if (!card) return;
    if (deck === "A") setDeckA(d => deckAddCard(d, card));
    else              setDeckB(d => deckAddCard(d, card));
    setIsDraggingAny(false);
    setDragCardId(null);
  }

  function handleDropSlot(deck: "A" | "B", slotIdx: number, e: React.DragEvent) {
    e.preventDefault();
    const card = getDropCard(e);
    if (!card) return;
    if (deck === "A") setDeckA(d => deckSetSlot(d, slotIdx, card));
    else              setDeckB(d => deckSetSlot(d, slotIdx, card));
    setIsDraggingAny(false);
    setDragCardId(null);
  }

  // ── Click to toggle ───────────────────────────────────────────────────────

  function handleCardClick(card: MatchupCard) {
    if (activeTarget === "A") {
      if (deckAIds.has(card.id)) setDeckA(d => deckRemoveCard(d, card.id));
      else                       setDeckA(d => deckAddCard(d, card));
    } else {
      if (deckBIds.has(card.id)) setDeckB(d => deckRemoveCard(d, card.id));
      else                       setDeckB(d => deckAddCard(d, card));
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      <PageHeader
        title="Análise de Matchup"
        description="Monte dois decks arrastando cartas e veja o win rate esperado de cada confronto."
      />

      {/* ── Deck Builder ──────────────────────────────────────────────────── */}
      <div className="flex gap-3 items-stretch">
        <DeckPanel
          label="Meu Deck"
          deck={deckA}
          accentColor="#10b981"
          isActive={activeTarget === "A"}
          onActivate={() => setActiveTarget("A")}
          onRemove={idx => setDeckA(d => deckRemoveAt(d, idx))}
          onDropArea={e => handleDropArea("A", e)}
          onDropSlot={(idx, e) => handleDropSlot("A", idx, e)}
          isDraggingAny={isDraggingAny}
        />

        {/* VS divider */}
        <div className="flex flex-col items-center justify-center gap-2 flex-shrink-0 py-2">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shadow-sm"
            style={{ background: "var(--surface-2)", border: "1.5px solid var(--border)" }}
          >
            <Swords size={15} style={{ color: "var(--text-3)" }} strokeWidth={2} />
          </div>
          <button
            onClick={() => { const tmp = [...deckA]; setDeckA([...deckB]); setDeckB(tmp); }}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-all"
            style={{ color: "var(--text-3)", border: "1px solid var(--border)", background: "#fff" }}
            title="Trocar Deck A e Deck B"
          >
            <ArrowLeftRight size={10} />
          </button>
        </div>

        <DeckPanel
          label="Adversário"
          deck={deckB}
          accentColor="#f59e0b"
          isActive={activeTarget === "B"}
          onActivate={() => setActiveTarget("B")}
          onRemove={idx => setDeckB(d => deckRemoveAt(d, idx))}
          onDropArea={e => handleDropArea("B", e)}
          onDropSlot={(idx, e) => handleDropSlot("B", idx, e)}
          isDraggingAny={isDraggingAny}
        />
      </div>

      {/* ── Controls bar ──────────────────────────────────────────────────── */}
      <div
        className="rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
        style={{ background: "#fff", border: "1px solid var(--border)" }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
            Clique adiciona:
          </span>
          {(["A", "B"] as const).map(t => (
            <button
              key={t}
              onClick={e => { e.stopPropagation(); setActiveTarget(t); }}
              className="px-4 py-1.5 rounded-lg text-[12px] font-bold transition-all"
              style={activeTarget === t
                ? { background: t === "A" ? "#10b981" : "#f59e0b", color: "#fff", boxShadow: `0 2px 6px ${t === "A" ? "#10b98144" : "#f59e0b44"}` }
                : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
            >
              Deck {t}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDeckA([...EMPTY_DECK])}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all"
            style={{ color: "#dc2626", border: "1px solid #fecaca", background: "#fff" }}
          >
            Limpar A
          </button>
          <button
            onClick={() => setDeckB([...EMPTY_DECK])}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all"
            style={{ color: "#dc2626", border: "1px solid #fecaca", background: "#fff" }}
          >
            Limpar B
          </button>
        </div>
      </div>

      {/* ── Trophy Range ──────────────────────────────────────────────────── */}
      <div className="card py-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
            Faixa de Troféus
          </span>
          {([null, ...TROPHY_RANGES] as (string | null)[]).map(r => (
            <button
              key={r ?? "all"}
              onClick={() => setTrophyRange(r)}
              className="px-3 py-1 rounded text-[12px] font-medium transition-all"
              style={trophyRange === r
                ? { background: "var(--blue)", color: "#fff" }
                : { background: "var(--surface-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
            >
              {r ?? "Todos"}
            </button>
          ))}
        </div>
      </div>

      {/* ── Card Gallery ──────────────────────────────────────────────────── */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>

        {/* Filter bar */}
        <div className="px-4 pt-4 pb-3 space-y-3" style={{ borderBottom: "1px solid var(--border)" }}>
          {/* Rarity tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {RARITY_TABS.map(r => (
              <button
                key={r.id}
                onClick={() => setRarityFilter(r.id)}
                className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-all"
                style={rarityFilter === r.id
                  ? { background: r.color, color: "#fff", boxShadow: `0 2px 8px ${r.color}55` }
                  : { background: r.bg, color: r.color }}
              >
                {r.label}
              </button>
            ))}
            <span className="ml-auto text-[12px]" style={{ color: "var(--text-3)" }}>
              {filtered.length} cartas
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-3)" }} />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar carta..."
              className="w-full pl-8 pr-3 py-2 rounded-xl text-[13px] outline-none"
              style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-1)" }}
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--text-3)" }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Card grid */}
        <div className="p-4 overflow-y-auto" style={{ maxHeight: "54vh" }}>
          {loadingCards ? (
            <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))" }}>
              {Array.from({ length: 24 }).map((_, i) => (
                <div key={i} className="rounded-xl" style={{ paddingTop: "130%", background: "var(--surface-2)", animation: "pulse 1.5s infinite" }} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center py-10 text-[13px]" style={{ color: "var(--text-3)" }}>
              Nenhuma carta encontrada
            </p>
          ) : (
            <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))" }}>
              {filtered.map(card => (
                <GalleryCard
                  key={card.id}
                  card={card}
                  inA={deckAIds.has(card.id)}
                  inB={deckBIds.has(card.id)}
                  onDragStart={e => handleDragStart(card, e)}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleCardClick(card)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Results ───────────────────────────────────────────────────────── */}
      {hasDecks ? (
        <div className="space-y-4">
          {/* Expected WR */}
          <div className="card flex items-center justify-between flex-wrap gap-3 py-3">
            <div className="flex items-center gap-3">
              <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>
                Win Rate Esperado (Deck A)
              </span>
              {isFetching ? (
                <div
                  className="w-5 h-5 border-2 rounded-full animate-spin"
                  style={{ borderColor: "var(--blue)", borderTopColor: "transparent" }}
                />
              ) : compareData?.expected_wr != null ? (
                <span
                  className="text-[26px] font-bold tabular-nums leading-none"
                  style={{ color: compareData.expected_wr >= 0.5 ? "#10b981" : "#ef4444" }}
                >
                  {(compareData.expected_wr * 100).toFixed(1)}%
                  <span className="text-[16px] ml-1">{compareData.expected_wr >= 0.5 ? "▲" : "▼"}</span>
                </span>
              ) : (
                <span className="text-[14px]" style={{ color: "var(--text-3)" }}>Sem dados suficientes</span>
              )}
            </div>
            {compareData && compareData.total_encounters > 0 && (
              <span className="text-[12px]" style={{ color: "var(--text-3)" }}>
                {compareData.total_encounters.toLocaleString("pt-BR")} batalhas analisadas
              </span>
            )}
          </div>

          {/* Pair matrix */}
          <div className="rounded-xl overflow-hidden" style={{ background: "#fff", border: "1px solid var(--border)" }}>
            <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--border)" }}>
              <p className="text-[11px]" style={{ color: "var(--text-3)" }}>
                Linhas: Deck A &nbsp;·&nbsp; Colunas: Deck B &nbsp;·&nbsp; Valores: win rate de cada carta do Deck A contra cada carta do Deck B
              </p>
            </div>
            <div className="overflow-x-auto p-4">
              <table style={{ borderCollapse: "separate", borderSpacing: 3 }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: 130 }} />
                    {deckB.filter(Boolean).map(c => (
                      <th key={c!.id} className="pb-2" style={{ width: 64, fontWeight: 500, color: "var(--text-2)" }}>
                        <div className="flex flex-col items-center gap-0.5">
                          {c!.icon_url && <img src={c!.icon_url} alt="" className="w-7 h-7 object-contain" />}
                          <span className="text-[9px] text-center leading-tight block truncate" style={{ maxWidth: 56 }}>
                            {c!.name}
                          </span>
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
                          {myCard!.icon_url && (
                            <img src={myCard!.icon_url} alt="" className="w-5 h-5 object-contain flex-shrink-0" />
                          )}
                          <span className="text-[11px] truncate" style={{ color: "var(--text-1)", maxWidth: 100 }}>
                            {myCard!.name}
                          </span>
                        </div>
                      </td>
                      {deckB.filter(Boolean).map(oppCard => {
                        const same = myCard!.id === oppCard!.id;
                        const pair = same ? null : pairLookup.get(`${myCard!.id}|${oppCard!.id}`);
                        const wr   = pair?.wr ?? null;
                        return (
                          <td key={oppCard!.id}>
                            <div
                              title={
                                same ? "Mesma carta"
                                : wr != null
                                ? `${(wr * 100).toFixed(1)}% — ${pair!.enc.toLocaleString("pt-BR")} batalhas`
                                : "Sem dados suficientes"
                              }
                              style={{
                                width: 60,
                                height: 36,
                                background: same ? "var(--surface-2)" : wrColor(wr),
                                borderRadius: 4,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 600,
                                color: "var(--text-1)",
                                fontSize: 11,
                                opacity: isFetching ? 0.5 : 1,
                                transition: "opacity .15s",
                              }}
                            >
                              {!same && wr != null ? `${(wr * 100).toFixed(0)}%` : ""}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Legend */}
          <div className="card flex items-center gap-4 flex-wrap py-3">
            <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: "var(--text-3)" }}>Legenda</span>
            {([{ wr: 0.57, label: "Vantagem" }, { wr: 0.50, label: "Neutro" }, { wr: 0.43, label: "Desvantagem" }] as const).map(({ wr, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: wrColor(wr) }} />
                <span className="text-[11px]" style={{ color: "var(--text-3)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card flex flex-col items-center gap-3 py-12" style={{ color: "var(--text-3)" }}>
          <Swords size={36} strokeWidth={1.2} style={{ opacity: 0.3 }} />
          <div className="text-center">
            <p className="text-[15px] font-semibold mb-1" style={{ color: "var(--text-2)" }}>
              Adicione cartas nos dois decks para ver os matchups
            </p>
            <p className="text-[12px]">
              Arraste cartas da galeria acima ou clique para adicionar ao deck ativo
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
