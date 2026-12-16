import { describe, expect, it } from "vitest";
import { cell, toCsv } from "../src/lib/csvWrite";
import { parseCsv } from "../src/lib/csv";
import { ruleBreakCost, tradesForDay, weeklyReport } from "../src/lib/reports";
import type { StatTrade } from "../src/lib/stats";

const t = (pnl: number | null, o: Partial<StatTrade> = {}): StatTrade => ({
  symbol: "SPY", status: pnl == null ? "open" : "closed", openDate: "2026-12-08", openTime: null,
  closeDate: pnl == null ? null : "2026-12-08", pnl, setup: null, followedRules: null, overnight: false, ...o,
});

describe("rule-break cost", () => {
  it("adds up dollars lost on broken-rule trades; wins offset the net only", () => {
    const r = ruleBreakCost([t(-30, { followedRules: false }), t(-10, { followedRules: false }), t(25, { followedRules: false }), t(-50, { followedRules: true }), t(5)]);
    expect(r).toEqual({ trades: 3, losses: 40, net: -15, unmarked: 1 });
  });
});

describe("weeklyReport", () => {
  const trades = [
    t(40, { setup: "2-1-2 reversal", symbol: "SPY" }),
    t(-25, { setup: "3-1-2 continuation", symbol: "QQQ", followedRules: false }),
    t(10, { setup: "2-1-2 reversal", symbol: "SPY" }),
    t(7, { symbol: "TSLA" }),
    t(100, { openDate: "2026-12-14", closeDate: "2026-12-14", setup: "other" }), // next week
    t(null),
  ];
  const r = weeklyReport(trades, "2026-12-10"); // Thursday of Dec 7–13
  it("covers the Monday–Sunday week by close date", () => {
    expect([r.start, r.end]).toEqual(["2026-12-07", "2026-12-13"]);
    expect(r.summary).toMatchObject({ trades: 4, totalPnl: 32 });
  });
  it("picks best and worst setup (trades without a setup are ignored)", () => {
    expect(r.bestSetup).toMatchObject({ key: "2-1-2 reversal", totalPnl: 50 });
    expect(r.worstSetup).toMatchObject({ key: "3-1-2 continuation", totalPnl: -25 });
  });
  it("picks best ticker and the rule-break cost", () => {
    expect(r.bestTicker?.key).toBe("SPY");
    expect(r.ruleBreak).toMatchObject({ trades: 1, losses: 25, net: -25 });
  });
  it("has no worst when there is only one row, and no rows when the week is empty", () => {
    expect(weeklyReport([t(5, { setup: "other" })], "2026-12-08").worstSetup).toBeNull();
    const e = weeklyReport([], "2026-12-08");
    expect([e.bestSetup, e.bestTicker]).toEqual([null, null]);
  });
});

describe("tradesForDay", () => {
  it("includes trades opened or closed that day", () => {
    const ts = [t(1), t(2, { openDate: "2026-12-07", closeDate: "2026-12-08" }), t(3, { openDate: "2026-12-07", closeDate: "2026-12-07" })];
    expect(tradesForDay(ts, "2026-12-08")).toHaveLength(2);
  });
});

describe("CSV export", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(cell('a,"b"\nc')).toBe('"a,""b""\nc"');
  });
  it("neutralizes spreadsheet formulas in text but keeps negative numbers", () => {
    expect(cell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(cell("-cmd")).toBe("'-cmd");
    expect(cell(-12.5)).toBe("-12.5");
  });
  it("round-trips through the importer's parser", () => {
    const csv = toCsv(["a", "b"], [["x,y", 1], [null, true]]);
    expect(parseCsv(csv)).toEqual([["a", "b"], ["x,y", "1"], ["", "yes"]]);
  });
});
