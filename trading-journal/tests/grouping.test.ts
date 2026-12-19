import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { groupFills } from "../src/lib/grouping";
import { parseRobinhoodCsv, type Fill } from "../src/lib/robinhood";

const sample = parseRobinhoodCsv(readFileSync("sample/robinhood_sample.csv", "utf8"));

let n = 0;
function opt(code: "BTO" | "STC" | "STO" | "BTC", date: string, qty: number, price: number, fee = 0, strike = 100): Fill {
  const side = code === "BTO" || code === "BTC" ? "buy" : "sell";
  const gross = qty * price * 100;
  return {
    key: `k${n}`, seq: n++, date, code, description: "", instrument: "call", symbol: "XYZ",
    expiry: "2026-12-18", strike, side, qty, price, amount: side === "buy" ? -(gross + fee) : gross - fee,
    fee, opens: code === "BTO" || code === "STO",
  };
}
const stock = (code: "Buy" | "Sell", date: string, qty: number, price: number): Fill => ({
  key: `k${n}`, seq: n++, date, code, description: "", instrument: "stock", symbol: "ABC",
  side: code === "Buy" ? "buy" : "sell", qty, price, amount: code === "Buy" ? -qty * price : qty * price,
  fee: 0, opens: code === "Buy",
});

describe("round-trip grouping on the sample file", () => {
  const { trades, warnings } = groupFills(sample.fills);
  const find = (sym: string, i = 0) => trades.filter((t) => t.symbol === sym)[i];

  it("produces 8 trades (7 closed, 1 open) and no warnings", () => {
    expect(trades).toHaveLength(8);
    expect(trades.filter((t) => t.status === "open")).toHaveLength(1);
    expect(warnings).toEqual([]);
  });

  it("SPY call: 3 in, scaled out 2 + 1 -> one trade", () => {
    const t = find("SPY", 0);
    expect(t).toMatchObject({ instrument: "call", qty: 3, entryPrice: 0.8, status: "closed", scaled: true, overnight: false });
    expect(t.exitPrice).toBeCloseTo(0.916667, 5);
    expect(t.fees).toBeCloseTo(0.12, 2);
    expect(t.pnl).toBe(34.88); // -240.06 + 219.96 + 54.98
    expect(t.pnlPct).toBeCloseTo(14.53, 2);
  });

  it("QQQ put loses $35.04", () => {
    expect(find("QQQ").pnl).toBe(-35.04);
  });

  it("TSLA stock: scale-in 2 + 1 then one sell", () => {
    const t = trades.find((x) => x.symbol === "TSLA" && x.status === "closed")!;
    expect(t.qty).toBe(3);
    expect(t.entryPrice).toBe(250.5);
    expect(t.exitPrice).toBe(254);
    expect(t.pnl).toBe(10.5);
    expect(t.pnlPct).toBeCloseTo(1.4, 2);
  });

  it("overnight option hold is tagged", () => {
    const t = find("SPY", 1);
    expect(t).toMatchObject({ instrument: "put", openDate: "2026-12-09", closeDate: "2026-12-10", overnight: true, pnl: 89.92 });
  });

  it("two scalps on the same contract in one day are separate trades", () => {
    const [a, b] = trades.filter((t) => t.symbol === "NVDA");
    expect([a.pnl, b.pnl]).toEqual([-50.04, 59.96]);
    expect([a.entryPrice, b.entryPrice]).toEqual([1.5, 0.7]);
  });

  it("an option that expires worthless closes at 0 for the full premium loss", () => {
    const t = find("AMD");
    expect(t).toMatchObject({ exitPrice: 0, pnl: -30.02, status: "closed", closeDate: "2026-12-11" });
  });

  it("a position still held is open with no P/L", () => {
    const t = trades.find((x) => x.status === "open")!;
    expect(t).toMatchObject({ symbol: "TSLA", qty: 1, pnl: null, exitPrice: null });
  });

  it("totals tie out to the cash in the file", () => {
    const closed = trades.filter((t) => t.status === "closed");
    const total = closed.reduce((s, t) => s + t.pnl!, 0);
    expect(total).toBeCloseTo(34.88 - 35.04 + 10.5 + 89.92 - 50.04 + 59.96 - 30.02, 2); // 80.16
  });
});

describe("edge cases", () => {
  it("partial entry fills on the same order stay in one trade", () => {
    const { trades } = groupFills([
      opt("BTO", "2026-12-01", 1, 1.0), opt("BTO", "2026-12-01", 1, 1.2), opt("BTO", "2026-12-01", 2, 1.1),
      opt("STC", "2026-12-01", 4, 1.5),
    ]);
    expect(trades).toHaveLength(1);
    expect(trades[0].qty).toBe(4);
    expect(trades[0].entryPrice).toBeCloseTo(1.1, 6);
    expect(trades[0].pnl).toBe(160); // (1.5-1.1)*4*100
  });

  it("a single sell can be split across a scale-out without leaking into the next trade", () => {
    const { trades } = groupFills([
      opt("BTO", "2026-12-01", 2, 1.0), opt("STC", "2026-12-01", 1, 1.5), opt("STC", "2026-12-01", 1, 0.5),
      opt("BTO", "2026-12-02", 1, 2.0),
    ]);
    expect(trades).toHaveLength(2);
    expect(trades[0]).toMatchObject({ status: "closed", pnl: 0, exitPrice: 1 });
    expect(trades[1]).toMatchObject({ status: "open", qty: 1 });
  });

  it("different strikes never mix", () => {
    const { trades } = groupFills([
      opt("BTO", "2026-12-01", 1, 1, 0, 100), opt("BTO", "2026-12-01", 1, 1, 0, 105),
      opt("STC", "2026-12-01", 1, 2, 0, 105), opt("STC", "2026-12-01", 1, 0.5, 0, 100),
    ]);
    expect(trades.map((t) => t.pnl).sort()).toEqual([-50, 100]);
  });

  it("short option (STO then BTC) profits when bought back lower", () => {
    const { trades } = groupFills([opt("STO", "2026-12-01", 1, 2.0), opt("BTC", "2026-12-01", 1, 1.5)]);
    expect(trades[0]).toMatchObject({ direction: "short", pnl: 50, entryPrice: 2, exitPrice: 1.5 });
  });

  it("a sell with no matching buy is ignored with a warning", () => {
    const { trades, warnings } = groupFills([stock("Sell", "2026-12-01", 5, 10)]);
    expect(trades).toHaveLength(0);
    expect(warnings[0]).toMatch(/no open position/);
  });

  it("selling more than held closes the trade and warns about the excess", () => {
    const { trades, warnings } = groupFills([stock("Buy", "2026-12-01", 2, 10), stock("Sell", "2026-12-01", 3, 11)]);
    expect(trades).toHaveLength(1);
    expect(trades[0].pnl).toBe(2);
    expect(warnings).toHaveLength(1);
  });

  it("fees reduce P/L", () => {
    const { trades } = groupFills([opt("BTO", "2026-12-01", 1, 1.0, 0.03), opt("STC", "2026-12-01", 1, 1.5, 0.04)]);
    expect(trades[0].fees).toBe(0.07);
    expect(trades[0].pnl).toBe(49.93);
  });
});
