export function money(n: number | null | undefined, signed = true): string {
  if (n == null) return "—";
  const abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : signed && n > 0 ? "+" : ""}$${abs}`;
}

export const pct = (n: number | null | undefined) => (n == null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short", month: "numeric", day: "numeric", timeZone: "UTC",
  });
}

export function contract(t: { symbol: string; instrument: string; expiry?: string | null; strike?: number | null }) {
  if (t.instrument === "stock") return t.symbol;
  const exp = t.expiry ? ` ${t.expiry.slice(5).replace("-", "/")}` : "";
  const strike = t.strike != null ? ` ${t.strike}` : "";
  return `${t.symbol}${exp}${strike}${t.instrument === "call" ? "C" : "P"}`;
}
