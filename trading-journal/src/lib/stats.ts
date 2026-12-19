import { roundTo } from "./pnl";

/** The slice of a trade the analytics need. */
export interface StatTrade {
  symbol: string;
  status: string;
  openDate: string;
  openTime: string | null;
  closeDate: string | null;
  pnl: number | null;
  setup: string | null;
  followedRules: boolean | null;
  overnight: boolean;
}

export interface Summary {
  trades: number;
  wins: number;
  losses: number;
  breakeven: number;
  totalPnl: number;
  winRate: number | null; // %
  avgWin: number | null;
  avgLoss: number | null; // positive dollars
  profitFactor: number | null; // null when there are no losses
  expectancy: number | null; // average $ per trade
}

/** Only finished trades with a P/L count toward stats. */
export const realized = <T extends StatTrade>(ts: T[]) => ts.filter((t) => t.status === "closed" && t.pnl != null);

/** The day a trade's P/L landed. */
export const pnlDate = (t: StatTrade) => t.closeDate ?? t.openDate;

export function summarize(ts: StatTrade[]): Summary {
  const r = realized(ts);
  const wins = r.filter((t) => t.pnl! > 0);
  const losses = r.filter((t) => t.pnl! < 0);
  const sum = (a: StatTrade[]) => a.reduce((s, t) => s + t.pnl!, 0);
  const grossWin = sum(wins);
  const grossLoss = -sum(losses);
  return {
    trades: r.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: r.length - wins.length - losses.length,
    totalPnl: roundTo(sum(r)),
    winRate: r.length ? roundTo((wins.length / r.length) * 100, 1) : null,
    avgWin: wins.length ? roundTo(grossWin / wins.length) : null,
    avgLoss: losses.length ? roundTo(grossLoss / losses.length) : null,
    profitFactor: grossLoss > 0 ? roundTo(grossWin / grossLoss) : null,
    expectancy: r.length ? roundTo(sum(r) / r.length) : null,
  };
}

export interface CurvePoint { date: string; equity: number; pnl: number }

/** Account balance after each closed trade, oldest first. */
export function equityCurve(ts: StatTrade[], startingBalance: number): CurvePoint[] {
  const r = realized(ts).sort((a, b) => pnlDate(a).localeCompare(pnlDate(b)) || a.openDate.localeCompare(b.openDate));
  let equity = startingBalance;
  return r.map((t) => {
    equity = roundTo(equity + t.pnl!);
    return { date: pnlDate(t), equity, pnl: t.pnl! };
  });
}

export interface Row extends Summary { key: string }

export function groupBy(ts: StatTrade[], keyOf: (t: StatTrade) => string, order?: string[]): Row[] {
  const groups = new Map<string, StatTrade[]>();
  for (const t of realized(ts)) {
    const k = keyOf(t);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(t);
  }
  const rows = [...groups].map(([key, g]) => ({ key, ...summarize(g) }));
  return order
    ? rows.sort((a, b) => (order.indexOf(a.key) + 99) % 99 - (order.indexOf(b.key) + 99) % 99 || a.key.localeCompare(b.key))
    : rows.sort((a, b) => b.totalPnl - a.totalPnl);
}

/** "First 30 min" = opened 09:30–09:59 (enter times in market time). */
export function timeOfDay(t: StatTrade): string {
  if (!t.openTime) return "No time entered";
  return t.openTime >= "09:30" && t.openTime < "10:00" ? "First 30 min" : "Rest of day";
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAY_ORDER = DAYS.slice(1, 6);
export const weekday = (iso: string) => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];

export const rulesLabel = (t: StatTrade) => (t.followedRules == null ? "Not marked" : t.followedRules ? "Followed rules" : "Broke rules");

export function dailyPnl(ts: StatTrade[]): Map<string, { pnl: number; trades: number }> {
  const m = new Map<string, { pnl: number; trades: number }>();
  for (const t of realized(ts)) {
    const d = pnlDate(t);
    const cur = m.get(d) ?? { pnl: 0, trades: 0 };
    m.set(d, { pnl: roundTo(cur.pnl + t.pnl!), trades: cur.trades + 1 });
  }
  return m;
}

export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sun
  return addDays(iso, -((dow + 6) % 7));
}

/** Realized P/L for the Mon–Sun week containing `today`. */
export function weekPnl(ts: StatTrade[], today: string) {
  const start = weekStart(today);
  const end = addDays(start, 6);
  const inWeek = realized(ts).filter((t) => pnlDate(t) >= start && pnlDate(t) <= end);
  return { start, end, pnl: roundTo(inWeek.reduce((s, t) => s + t.pnl!, 0)), trades: inWeek.length };
}

export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Cells for one month's calendar (Mon-first). `null` pads the grid. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
