import { describe, expect, it } from "vitest";
import { actualLoss, computeManualPnl, exceededPlannedRisk, formatHold, holdMinutes } from "../src/lib/pnl";

describe("computeManualPnl", () => {
  it("long option: (exit - entry) * qty * 100 - fees", () => {
    expect(computeManualPnl({ instrument: "call", direction: "long", qty: 2, entryPrice: 0.5, exitPrice: 0.8, fees: 0.1 }))
      .toEqual({ pnl: 59.9, pnlPct: 59.9 });
  });
  it("stock loss", () => {
    expect(computeManualPnl({ instrument: "stock", direction: "long", qty: 10, entryPrice: 20, exitPrice: 19, fees: 0 }))
      .toEqual({ pnl: -10, pnlPct: -5 });
  });
  it("short profits when price falls", () => {
    expect(computeManualPnl({ instrument: "stock", direction: "short", qty: 10, entryPrice: 20, exitPrice: 19, fees: 0 }).pnl).toBe(10);
  });
});

describe("hold time", () => {
  it("same day in minutes", () => {
    expect(holdMinutes("2026-12-07", "09:35", "2026-12-07", "10:20")).toBe(45);
    expect(formatHold({ openDate: "2026-12-07", openTime: "09:35", closeDate: "2026-12-07", closeTime: "10:20" })).toBe("45m");
    expect(formatHold({ openDate: "2026-12-07", openTime: "09:35", closeDate: "2026-12-07", closeTime: "11:50" })).toBe("2h 15m");
  });
  it("across days", () => {
    expect(holdMinutes("2026-12-09", "15:00", "2026-12-10", "10:00")).toBe(19 * 60);
  });
  it("no times: dashes for same day, day count for overnight", () => {
    expect(formatHold({ openDate: "2026-12-07", closeDate: "2026-12-07" })).toBe("—");
    expect(formatHold({ openDate: "2026-12-09", closeDate: "2026-12-10" })).toBe("1d");
  });
});

describe("planned risk", () => {
  it("actual loss is positive dollars lost", () => {
    expect(actualLoss(-35.04)).toBe(35.04);
    expect(actualLoss(10)).toBe(0);
    expect(actualLoss(null)).toBe(0);
  });
  it("flags loss past planned risk, not at it", () => {
    expect(exceededPlannedRisk(-35.04, 20)).toBe(true);
    expect(exceededPlannedRisk(-20, 20)).toBe(false);
    expect(exceededPlannedRisk(50, 20)).toBe(false);
    expect(exceededPlannedRisk(-35, null)).toBe(false);
    expect(exceededPlannedRisk(null, 20)).toBe(false);
  });
});
