import { createHash } from "node:crypto";
import { parseCsv } from "./csv";
import { multiplier, type Instrument } from "./pnl";

export interface Fill {
  key: string;
  date: string; // YYYY-MM-DD
  seq: number; // chronological order within the file
  code: string; // BTO | STC | STO | BTC | Buy | Sell | OEXP | OASGN | OEXCS
  description: string;
  instrument: Instrument;
  symbol: string;
  expiry?: string;
  strike?: number;
  side: "buy" | "sell";
  qty: number;
  price: number;
  amount: number; // signed cash, net of fees
  fee: number;
  opens: boolean; // can this fill open a position?
  special?: "expired" | "assigned" | "exercised";
}

export interface ParseResult {
  fills: Fill[];
  skipped: Record<string, number>; // non-trade rows by Trans Code (ACH, CDIV, ...)
  warnings: string[];
}

const OPTION_CODES = new Set(["BTO", "STC", "STO", "BTC"]);
const SPECIAL_CODES: Record<string, Fill["special"]> = { OEXP: "expired", OASGN: "assigned", OEXCS: "exercised" };

/** "$1,234.50" -> 1234.5, "($250.00)" -> -250, "" -> null */
export function parseMoney(raw: string | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-");
  const digits = s.replace(/[^0-9.]/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

/** "12/7/2026" or "2026-12-07" -> "2026-12-07" */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return iso ? iso[1] : null;
}

/** "SPY 12/7/2026 Call $600.00" */
export function parseOptionDescription(desc: string) {
  // Expirations/assignments read "Option Expiration for SPY 3/17/2026 Call $682.00".
  const clean = desc.trim().replace(/^Option\s+(?:Expiration|Assignment|Exercise)\s+for\s+/i, "");
  const m = /^(.+?)\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+(Call|Put)\s+\$?([\d,]+(?:\.\d+)?)/i.exec(clean);
  if (!m) return null;
  return {
    symbol: m[1].trim().toUpperCase(),
    expiry: parseDate(m[2])!,
    instrument: m[3].toLowerCase() as "call" | "put",
    strike: Number(m[4].replace(/,/g, "")),
  };
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Parses a Robinhood account-activity CSV (Account > Statements & History > Reports).
 * Columns: Activity Date, Process Date, Settle Date, Instrument, Description, Trans Code,
 * Quantity, Price, Amount. Only trade rows become fills; everything else is counted in `skipped`.
 * The export has dates but NO times, so the order of same-day fills comes from file order.
 */
export function parseRobinhoodCsv(text: string): ParseResult {
  const rows = parseCsv(text);
  const result: ParseResult = { fills: [], skipped: {}, warnings: [] };
  if (!rows.length) {
    result.warnings.push("The file is empty.");
    return result;
  }

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const idx = {
    date: col("activity date"),
    instrument: col("instrument"),
    desc: col("description"),
    code: col("trans code"),
    qty: col("quantity"),
    price: col("price"),
    amount: col("amount"),
  };
  const missing = Object.entries(idx).filter(([, i]) => i < 0).map(([k]) => k);
  if (missing.length) {
    result.warnings.push(
      `This doesn't look like a Robinhood activity CSV (missing columns: ${missing.join(", ")}).`,
    );
    return result;
  }

  type Raw = Omit<Fill, "key" | "seq">;
  const raws: Raw[] = [];

  for (const r of rows.slice(1)) {
    const code = (r[idx.code] ?? "").trim();
    if (!code) continue; // blank / disclaimer lines
    const upper = code.toUpperCase();
    const isOption = OPTION_CODES.has(upper);
    const special = SPECIAL_CODES[upper];
    const isStock = upper === "BUY" || upper === "SELL";

    if (!isOption && !special && !isStock) {
      result.skipped[code] = (result.skipped[code] ?? 0) + 1;
      continue;
    }

    const date = parseDate(r[idx.date] ?? "");
    const description = (r[idx.desc] ?? "").replace(/\s+/g, " ").trim();
    if (!date) {
      result.warnings.push(`Skipped a ${code} row with an unreadable date: "${r[idx.date]}".`);
      continue;
    }

    let instrument: Instrument = "stock";
    let symbol = (r[idx.instrument] ?? "").trim().toUpperCase();
    let expiry: string | undefined;
    let strike: number | undefined;

    if (isOption || special) {
      const o = parseOptionDescription(description);
      if (!o) {
        if (special && !description) continue;
        result.warnings.push(`Skipped a ${code} row on ${date}: couldn't read the contract from "${description}".`);
        continue;
      }
      ({ symbol, expiry, strike, instrument } = o);
    }
    if (!symbol) {
      result.warnings.push(`Skipped a ${code} row on ${date}: no ticker.`);
      continue;
    }

    if (special) {
      // The exact quantity is recomputed from the open position when grouping.
      raws.push({
        date, code: upper, description, instrument, symbol, expiry, strike,
        side: "sell", qty: Math.abs(parseMoney(r[idx.qty]) ?? 0), price: 0, amount: 0, fee: 0,
        opens: false, special,
      });
      continue;
    }

    const qty = Math.abs(parseMoney(r[idx.qty]) ?? NaN);
    const price = parseMoney(r[idx.price]);
    const amount = parseMoney(r[idx.amount]);
    if (!Number.isFinite(qty) || qty <= 0 || price == null || amount == null) {
      result.warnings.push(`Skipped a ${code} row on ${date} (${symbol}): missing quantity, price or amount.`);
      continue;
    }

    const side = upper === "BTO" || upper === "BTC" || upper === "BUY" ? "buy" : "sell";
    const gross = qty * price * multiplier(instrument);
    // Robinhood's Amount is net of regulatory fees, so fee = difference from price * qty.
    const fee = round4(Math.max(0, side === "buy" ? Math.abs(amount) - gross : gross - amount));

    raws.push({
      date, code: isStock ? (upper === "BUY" ? "Buy" : "Sell") : upper, description, instrument, symbol,
      expiry, strike, side, qty, price, amount, fee,
      opens: upper === "BTO" || upper === "STO" || upper === "BUY",
    });
  }

  // Robinhood lists newest first. Put rows in chronological order so same-day fills keep their order.
  if (raws.length > 1 && raws[0].date >= raws[raws.length - 1].date) raws.reverse();

  const seen = new Map<string, number>();
  raws.forEach((raw, seq) => {
    const base = [raw.date, raw.code, raw.description, raw.symbol, raw.qty, raw.price, raw.amount].join("|");
    const occurrence = seen.get(base) ?? 0; // identical rows (e.g. two equal scalps) stay distinct
    seen.set(base, occurrence + 1);
    const key = createHash("sha1").update(`${base}|${occurrence}`).digest("hex").slice(0, 16);
    result.fills.push({ ...raw, key, seq });
  });

  return result;
}
