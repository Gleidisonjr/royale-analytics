/** Formata contagem de batalhas para UI (navbar, footer). */
export function formatBattleCount(n: number | undefined | null): string {
  if (n == null || n <= 0) return "500k+";
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return m >= 10 ? `${Math.round(m)}M+` : `${m.toFixed(1)}M+`;
  }
  if (n >= 10_000) return `${Math.round(n / 1_000)}k+`;
  return n.toLocaleString("pt-BR");
}
