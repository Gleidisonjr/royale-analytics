import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Hash, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { matchupApi, type MatchupCard } from "../lib/api";

export function GlobalSearch() {
  const navigate = useNavigate();
  const [query, setQuery]   = useState("");
  const [open, setOpen]     = useState(false);
  const ref                 = useRef<HTMLDivElement>(null);
  const inputRef            = useRef<HTMLInputElement>(null);

  const { data } = useQuery({
    queryKey: ["matchup-cards"],
    queryFn:  matchupApi.cards,
    staleTime: 10 * 60 * 1000,
  });

  const cards: MatchupCard[] = data?.cards ?? [];

  const isPlayerTag = query.startsWith("#");
  const q = query.trim();

  const filtered: MatchupCard[] = q.length >= 2 && !isPlayerTag
    ? cards.filter(c => c.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
    : [];

  const showDropdown = open && (filtered.length > 0 || (isPlayerTag && q.length >= 2));

  function clear() {
    setQuery("");
    inputRef.current?.focus();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!q) return;
    if (isPlayerTag) {
      navigate(`/player?tag=${encodeURIComponent(q.replace("#", ""))}`);
      setQuery("");
      setOpen(false);
    } else if (filtered.length === 1) {
      navigate(`/card/${filtered[0].id}`);
      setQuery("");
      setOpen(false);
    }
  }

  const selectCard = useCallback((id: string) => {
    navigate(`/card/${id}`);
    setQuery("");
    setOpen(false);
  }, [navigate]);

  function handlePlayerSearch() {
    if (!q) return;
    navigate(`/player?tag=${encodeURIComponent(q.replace("#", ""))}`);
    setQuery("");
    setOpen(false);
  }

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  return (
    <div ref={ref} className="relative">
      <form onSubmit={handleSubmit}>
        <div className="relative flex items-center">
          <Search size={13} className="absolute left-2.5 pointer-events-none" style={{ color: "var(--text-3)" }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Carta ou #TAG jogador..."
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            className="w-44 sm:w-56 lg:w-64 h-8 pl-8 pr-7 text-[12.5px] rounded-lg outline-none transition-all"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              color: "var(--text-1)",
            }}
            onFocusCapture={e => (e.currentTarget.style.borderColor = "var(--purple)")}
            onBlur={e => (e.currentTarget.style.borderColor = "var(--border)")}
          />
          {q && (
            <button
              type="button"
              onMouseDown={e => { e.preventDefault(); clear(); }}
              className="absolute right-2 flex items-center justify-center"
              style={{ color: "var(--text-3)" }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </form>

      {showDropdown && (
        <div
          className="absolute top-full mt-1.5 left-0 w-64 rounded-xl shadow-xl py-1.5 z-50"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          {filtered.length > 0 && (
            <>
              <p className="text-[10px] uppercase tracking-widest font-semibold px-3 pb-1 pt-0.5" style={{ color: "var(--text-3)" }}>
                Cartas
              </p>
              {filtered.map(card => (
                <button
                  key={card.id}
                  onMouseDown={() => selectCard(card.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left transition-colors"
                  style={{ color: "var(--text-1)" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >
                  <img src={card.icon_url} alt={card.name} className="w-7 h-7 object-contain flex-shrink-0" />
                  <span className="text-[13px] font-medium truncate">{card.name}</span>
                  {card.elixir != null && (
                    <span className="ml-auto text-[11px] font-bold flex-shrink-0" style={{ color: "#a855f7" }}>
                      {card.elixir}
                    </span>
                  )}
                </button>
              ))}
            </>
          )}

          {isPlayerTag && q.length >= 2 && (
            <>
              {filtered.length > 0 && <div className="my-1.5" style={{ borderTop: "1px solid var(--border)" }} />}
              <p className="text-[10px] uppercase tracking-widest font-semibold px-3 pb-1" style={{ color: "var(--text-3)" }}>
                Jogador
              </p>
              <button
                onMouseDown={handlePlayerSearch}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left transition-colors"
                style={{ color: "var(--text-1)" }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                <div
                  className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                  style={{ background: "var(--purple-light)" }}
                >
                  <Hash size={14} style={{ color: "var(--purple)" }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium truncate">{q}</p>
                  <p className="text-[11px]" style={{ color: "var(--text-3)" }}>Buscar perfil</p>
                </div>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
