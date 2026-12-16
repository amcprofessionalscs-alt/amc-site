export type Instrument = "stock" | "call" | "put";
export type Direction = "long" | "short";

/** Options contracts control 100 shares. */
export const multiplier = (i: Instrument) => (i === "stock" ? 1 : 100);

export function roundTo(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * f) / f;
}

/** P/L for a manually entered trade. `fees` is the total for the round trip. */
export function computeManualPnl(a: {
  instrument: Instrument;
  direction: Direction;
  qty: number;
  entryPrice: number;
  exitPrice: number;
  fees: number;
}) {
  const m = multiplier(a.instrument);
  const sign = a.direction === "long" ? 1 : -1;
  const gross = (a.exitPrice - a.entryPrice) * a.qty * m * sign;
  const pnl = roundTo(gross - a.fees);
  const basis = a.entryPrice * a.qty * m;
  return { pnl, pnlPct: basis > 0 ? roundTo((pnl / basis) * 100) : null };
}

const toMs = (date: string, time: string) => {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return Date.UTC(y, mo - 1, d, h, mi);
};

/** Minutes between open and close, or null if either time is unknown. */
export function holdMinutes(
  openDate: string,
  openTime: string | null | undefined,
  closeDate: string | null | undefined,
  closeTime: string | null | undefined,
): number | null {
  if (!openTime || !closeDate || !closeTime) return null;
  const mins = Math.round((toMs(closeDate, closeTime) - toMs(openDate, openTime)) / 60000);
  return mins >= 0 ? mins : null;
}

export function formatHold(t: {
  openDate: string;
  openTime?: string | null;
  closeDate?: string | null;
  closeTime?: string | null;
}): string {
  const mins = holdMinutes(t.openDate, t.openTime, t.closeDate, t.closeTime);
  if (mins != null) {
    if (mins < 60) return `${mins}m`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    return `${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h`;
  }
  if (t.closeDate && t.closeDate !== t.openDate) {
    const days = Math.round((toMs(t.closeDate, "00:00") - toMs(t.openDate, "00:00")) / 86400000);
    return `${days}d`;
  }
  return "—";
}

/** Dollar loss on a trade (0 if it made money or is still open). */
export const actualLoss = (pnl: number | null | undefined) => (pnl != null && pnl < 0 ? -pnl : 0);

/** True when the loss went past the planned risk (what the stop should have capped). */
export function exceededPlannedRisk(
  pnl: number | null | undefined,
  plannedRisk: number | null | undefined,
  tolerance = 0.005,
): boolean {
  if (pnl == null || plannedRisk == null) return false;
  return actualLoss(pnl) > plannedRisk + tolerance;
}
