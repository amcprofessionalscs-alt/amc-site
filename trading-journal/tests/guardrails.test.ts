import { describe, expect, it } from "vitest";
import { evaluateGuardrails, type GuardTrade } from "../src/lib/guardrails";

const S = { maxRiskPerTrade: 20, maxDailyLoss: 40, maxTradesPerDay: 3 };
const T = "2026-12-16";
const tr = (pnl: number | null, o: Partial<GuardTrade> = {}): GuardTrade => ({
  symbol: "SPY", status: pnl == null ? "open" : "closed", openDate: T, openTime: null,
  closeDate: pnl == null ? null : T, pnl, setup: null, followedRules: null, overnight: false, plannedRisk: null, ...o,
});
const levels = (ts: GuardTrade[]) => evaluateGuardrails(ts, S, T).warnings.map((w) => w.level + ":" + w.text.slice(0, 20));

describe("guardrails", () => {
  it("is quiet with no trades or small activity", () => {
    expect(evaluateGuardrails([], S, T).warnings).toEqual([]);
    expect(evaluateGuardrails([tr(10)], S, T).warnings).toEqual([]);
  });
  it("hits the daily loss limit at exactly the limit and nets wins against losses", () => {
    expect(evaluateGuardrails([tr(-20), tr(-20)], S, T).warnings.some((w) => w.level === "hit" && /loss limit/.test(w.text))).toBe(true);
    expect(evaluateGuardrails([tr(-30), tr(15)], S, T).todayLoss).toBe(15);
    expect(evaluateGuardrails([tr(25)], S, T).todayLoss).toBe(0);
  });
  it("warns near 75% of the loss limit", () => {
    expect(evaluateGuardrails([tr(-30)], S, T).warnings.map((w) => w.level)).toContain("near");
  });
  it("trade count: one left, then reached (open trades count)", () => {
    expect(levels([tr(5), tr(5)])).toEqual(["near:One trade left today"]);
    expect(evaluateGuardrails([tr(5), tr(5), tr(null)], S, T).warnings[0]).toMatchObject({ level: "hit" });
  });
  it("ignores yesterday's trades but reports carried positions", () => {
    const y = "2026-12-15";
    const r = evaluateGuardrails([tr(-80, { openDate: y, closeDate: y }), tr(null, { openDate: y })], S, T);
    expect(r.todayLoss).toBe(0);
    expect(r.todayTrades).toBe(0);
    expect(r.warnings).toEqual([{ level: "info", text: "1 open position carried from a prior day." }]);
  });
  it("flags trades that lost more than planned risk", () => {
    expect(evaluateGuardrails([tr(-25)], S, T).riskBreaches).toBe(1);
    expect(evaluateGuardrails([tr(-25, { plannedRisk: 30 })], S, T).riskBreaches).toBe(0);
  });
  it("a limit of 0 disables that guardrail", () => {
    expect(evaluateGuardrails([tr(-500), tr(1), tr(1), tr(1)], { ...S, maxDailyLoss: 0, maxTradesPerDay: 0 }, T).warnings.map((w) => w.level)).toEqual(["hit"]); // only risk breach
  });
});
