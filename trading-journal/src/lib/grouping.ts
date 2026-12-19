import type { Fill } from "./robinhood";
import { multiplier, roundTo, type Direction, type Instrument } from "./pnl";

export interface TradePiece {
  fillKey: string;
  role: "entry" | "exit";
  qty: number; // part of the fill that belongs to this trade
}

export interface TradeDraft {
  openKey: string; // position + first entry fill: stable across re-imports
  symbol: string;
  instrument: Instrument;
  expiry?: string;
  strike?: number;
  direction: Direction;
  status: "open" | "closed";
  openDate: string;
  closeDate: string | null;
  qty: number; // total entered (includes scale-ins)
  entryPrice: number; // weighted average
  exitPrice: number | null; // weighted average (scale-outs combined)
  fees: number;
  pnl: number | null; // net of fees; null while open
  pnlPct: number | null; // pnl / entry gross value
  overnight: boolean;
  scaled: boolean; // more than one entry or exit fill
  pieces: TradePiece[];
}

export interface GroupResult {
  trades: TradeDraft[];
  warnings: string[];
}

const EPS = 1e-9;

interface Part {
  fillKey: string;
  role: "entry" | "exit";
  date: string;
  qty: number;
  gross: number;
  cash: number;
  fee: number;
}

const positionKey = (f: Fill) =>
  f.instrument === "stock" ? `${f.symbol}|stock` : `${f.symbol}|${f.instrument}|${f.expiry}|${f.strike}`;

const label = (f: Fill) =>
  f.instrument === "stock" ? f.symbol : `${f.symbol} ${f.expiry} ${f.strike}${f.instrument === "call" ? "C" : "P"}`;

/**
 * Groups fills into round trips: a trade starts when a position goes from flat to non-flat and ends
 * when it returns to flat. Partial fills and scale-ins/outs stay inside one trade. Fills are walked in
 * date order (file order breaks same-day ties), so several scalps in one day become separate trades.
 */
export function groupFills(fills: Fill[]): GroupResult {
  const byPosition = new Map<string, Fill[]>();
  for (const f of fills) {
    const k = positionKey(f);
    (byPosition.get(k) ?? byPosition.set(k, []).get(k)!).push(f);
  }

  const trades: TradeDraft[] = [];
  const warnings: string[] = [];

  for (const [posKey, list] of byPosition) {
    list.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
    let pos = 0; // signed: + long, - short
    let cur: { direction: Direction; parts: Part[]; first: Fill } | null = null;

    const close = (status: "open" | "closed") => {
      if (cur) trades.push(finalize(posKey, cur, status));
      cur = null;
    };

    for (const f of list) {
      let qty = f.qty;
      let sign = f.side === "buy" ? 1 : -1;
      let amount = f.amount;
      let fee = f.fee;
      let price = f.price;

      if (f.special) {
        // Expired / assigned / exercised: the whole position closes at $0 (premium only).
        if (Math.abs(pos) < EPS) continue;
        qty = Math.abs(pos);
        sign = pos > 0 ? -1 : 1;
        amount = 0;
        fee = 0;
        price = 0;
      }

      let remaining = qty;
      while (remaining > EPS) {
        const part = (role: "entry" | "exit", q: number): Part => ({
          fillKey: f.key,
          role,
          date: f.date,
          qty: q,
          gross: q * price * multiplier(f.instrument),
          cash: amount * (q / qty),
          fee: fee * (q / qty),
        });

        if (Math.abs(pos) < EPS) {
          pos = 0;
          if (!f.opens) {
            warnings.push(
              `${label(f)}: ${remaining} ${f.code} on ${f.date} has no open position in this data (opened before the file?). Ignored.`,
            );
            break;
          }
          cur = { direction: sign > 0 ? "long" : "short", parts: [part("entry", remaining)], first: f };
          pos = sign * remaining;
          remaining = 0;
        } else if (Math.sign(pos) === sign) {
          if (!f.opens) {
            warnings.push(`${label(f)}: ${f.code} on ${f.date} doesn't match the open position. Ignored.`);
            break;
          }
          cur!.parts.push(part("entry", remaining));
          pos += sign * remaining;
          remaining = 0;
        } else {
          const q = Math.min(remaining, Math.abs(pos));
          cur!.parts.push(part("exit", q));
          pos += sign * q;
          remaining -= q;
          if (Math.abs(pos) < EPS) {
            pos = 0;
            close("closed");
          }
        }
      }
    }
    if (cur) close("open");
  }

  trades.sort((a, b) => a.openDate.localeCompare(b.openDate) || a.openKey.localeCompare(b.openKey));
  return { trades, warnings };
}

function finalize(
  posKey: string,
  t: { direction: Direction; parts: Part[]; first: Fill },
  status: "open" | "closed",
): TradeDraft {
  const f = t.first;
  const m = multiplier(f.instrument);
  const entries = t.parts.filter((p) => p.role === "entry");
  const exits = t.parts.filter((p) => p.role === "exit");
  const sum = (a: Part[], k: "qty" | "gross" | "cash" | "fee") => a.reduce((s, p) => s + p[k], 0);

  const entryQty = sum(entries, "qty");
  const entryGross = sum(entries, "gross");
  const exitQty = sum(exits, "qty");
  const closed = status === "closed";
  const pnl = closed ? roundTo(sum(t.parts, "cash")) : null;
  const closeDate = closed ? exits[exits.length - 1].date : null;
  const openDate = entries[0].date;

  return {
    openKey: `${posKey}#${f.key}`,
    symbol: f.symbol,
    instrument: f.instrument,
    expiry: f.expiry,
    strike: f.strike,
    direction: t.direction,
    status,
    openDate,
    closeDate,
    qty: roundTo(entryQty, 6),
    entryPrice: roundTo(entryGross / (entryQty * m), 6),
    exitPrice: exitQty > 0 ? roundTo(sum(exits, "gross") / (exitQty * m), 6) : null,
    fees: roundTo(sum(t.parts, "fee")),
    pnl,
    pnlPct: pnl != null && entryGross > 0 ? roundTo((pnl / entryGross) * 100) : null,
    overnight: closed ? closeDate !== openDate : false,
    scaled: entries.length > 1 || exits.length > 1,
    pieces: t.parts.map((p) => ({ fillKey: p.fillKey, role: p.role, qty: p.qty })),
  };
}
