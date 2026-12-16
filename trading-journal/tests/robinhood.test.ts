import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDate, parseMoney, parseOptionDescription, parseRobinhoodCsv } from "../src/lib/robinhood";

const sample = readFileSync("sample/robinhood_sample.csv", "utf8");

describe("field parsing", () => {
  it("parses money formats", () => {
    expect(parseMoney("$1,234.50")).toBe(1234.5);
    expect(parseMoney("($250.00)")).toBe(-250);
    expect(parseMoney("-$5.10")).toBe(-5.1);
    expect(parseMoney("")).toBeNull();
  });
  it("parses dates", () => {
    expect(parseDate("12/7/2026")).toBe("2026-12-07");
    expect(parseDate("2026-12-07")).toBe("2026-12-07");
  });
  it("parses option descriptions", () => {
    expect(parseOptionDescription("SPY 12/7/2026 Call $600.00")).toEqual({
      symbol: "SPY", expiry: "2026-12-07", instrument: "call", strike: 600,
    });
    expect(parseOptionDescription("Tesla")).toBeNull();
  });
});

describe("parseRobinhoodCsv on the sample file", () => {
  const r = parseRobinhoodCsv(sample);
  it("keeps trade rows and counts the rest as skipped", () => {
    expect(r.fills).toHaveLength(17);
    expect(r.skipped).toEqual({ CDIV: 1, ACH: 1 });
    expect(r.warnings).toEqual([]);
  });
  it("puts fills in chronological order (file is newest-first)", () => {
    expect(r.fills[0].code).toBe("BTO");
    expect(r.fills[0].date).toBe("2026-12-07");
    expect(r.fills.at(-1)!.symbol).toBe("TSLA");
  });
  it("derives fees from Amount vs price * qty", () => {
    const bto = r.fills.find((f) => f.code === "BTO" && f.symbol === "SPY" && f.qty === 3)!;
    expect(bto.fee).toBeCloseTo(0.06, 4);
    expect(bto.opens).toBe(true);
    const tsla = r.fills.find((f) => f.code === "Sell")!;
    expect(tsla.fee).toBe(0);
  });
  it("gives identical rows distinct keys and is stable between parses", () => {
    const dup = sample + sample.split("\n").slice(1, 2).join("\n") + "\n" + sample.split("\n")[1] + "\n";
    const keys = parseRobinhoodCsv(dup).fills.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(parseRobinhoodCsv(sample).fills.map((f) => f.key)).toEqual(r.fills.map((f) => f.key));
  });
  it("rejects files that are not Robinhood activity exports", () => {
    expect(parseRobinhoodCsv("a,b\n1,2").warnings[0]).toMatch(/doesn't look like/);
  });
});
