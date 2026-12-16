import { describe, expect, it } from "vitest";
import {
  dailyPnl, equityCurve, groupBy, monthGrid, rulesLabel, summarize, timeOfDay, weekPnl, weekStart, weekday,
  type StatTrade,
} from "../src/lib/stats";

const t = (pnl: number | null, o: Partial<StatTrade> = {}): StatTrade => ({
  symbol: "SPY", status: pnl == null ? "open" : "closed", openDate: "2026-12-07", openTime: null,
  closeDate: pnl == null ? null : "2026-12-07", pnl, setup: null, followedRules: null, overnight: false, ...o,
});

describe("summarize", () => {
  const trades = [t(30), t(50), t(-20), t(-40), t(0), t(null)];
  const s = summarize(trades);
  it("ignores open trades and counts breakeven separately", () => {
    expect(s).toMatchObject({ trades: 5, wins: 2, losses: 2, breakeven: 1, totalPnl: 20 });
  });
  it("win rate, avg win/loss, profit factor, expectancy", () => {
    expect(s.winRate).toBe(40);
    expect(s.avgWin).toBe(40);
    expect(s.avgLoss).toBe(30);
    expect(s.profitFactor).toBe(1.33); // 80 / 60
    expect(s.expectancy).toBe(4); // 20 / 5
  });
  it("handles empty and all-winner sets", () => {
    expect(summarize([]).winRate).toBeNull();
    expect(summarize([t(10)]).profitFactor).toBeNull();
  });
});

describe("equityCurve", () => {
  it("starts from the account size and orders by close date", () => {
    const c = equityCurve([t(-10, { closeDate: "2026-12-09" }), t(25, { closeDate: "2026-12-08" })], 400);
    expect(c.map((p) => p.equity)).toEqual([425, 415]);
  });
});

describe("breakdowns", () => {
  it("groups by setup", () => {
    const rows = groupBy([t(10, { setup: "a" }), t(-4, { setup: "a" }), t(5, { setup: "b" })], (x) => x.setup ?? "none");
    expect(rows.map((r) => [r.key, r.totalPnl, r.trades])).toEqual([["a", 6, 2], ["b", 5, 1]].sort((x, y) => (y[1] as number) - (x[1] as number)));
  });
  it("time-of-day buckets", () => {
    expect(timeOfDay(t(1, { openTime: "09:30" }))).toBe("First 30 min");
    expect(timeOfDay(t(1, { openTime: "09:59" }))).toBe("First 30 min");
    expect(timeOfDay(t(1, { openTime: "10:00" }))).toBe("Rest of day");
    expect(timeOfDay(t(1))).toBe("No time entered");
  });
  it("weekday and rules labels", () => {
    expect(weekday("2026-12-07")).toBe("Monday");
    expect(rulesLabel(t(1, { followedRules: false }))).toBe("Broke rules");
    expect(rulesLabel(t(1))).toBe("Not marked");
  });
});

describe("calendar + weekly goal", () => {
  it("sums daily P/L", () => {
    expect(dailyPnl([t(10), t(-3), t(5, { closeDate: "2026-12-08" })]).get("2026-12-07")).toEqual({ pnl: 7, trades: 2 });
  });
  it("weeks run Monday to Sunday", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14"); // Wednesday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday belongs to the prior week
    const w = weekPnl([t(10), t(5, { closeDate: "2026-12-13" }), t(7, { closeDate: "2026-12-14" })], "2026-12-10");
    expect(w).toMatchObject({ start: "2026-12-07", end: "2026-12-13", pnl: 15, trades: 2 });
  });
  it("builds a Mon-first month grid", () => {
    const g = monthGrid(2026, 12); // Dec 1 2026 is a Tuesday
    expect(g[0].slice(0, 2)).toEqual([null, "2026-12-01"]);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
});
