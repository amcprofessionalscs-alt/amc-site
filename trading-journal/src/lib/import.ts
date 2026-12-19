import type { Fill as DbFill } from "@prisma/client";
import { prisma } from "./db";
import { groupFills, type TradeDraft } from "./grouping";
import { parseRobinhoodCsv, type Fill } from "./robinhood";

export interface ImportSummary {
  newFills: number;
  duplicateFills: number;
  tradesTotal: number;
  tradesOpen: number;
  skipped: Record<string, number>;
  warnings: string[];
}

const toFill = (r: DbFill): Fill => ({
  key: r.key, date: r.date, seq: r.seq, code: r.code, description: r.description,
  instrument: r.instrument as Fill["instrument"], symbol: r.symbol,
  expiry: r.expiry ?? undefined, strike: r.strike ?? undefined,
  side: r.side as Fill["side"], qty: r.qty, price: r.price, amount: r.amount, fee: r.fee,
  opens: r.opens, special: (r.special as Fill["special"]) ?? undefined,
});

const tradeData = (d: TradeDraft) => ({
  symbol: d.symbol, instrument: d.instrument, expiry: d.expiry ?? null, strike: d.strike ?? null,
  direction: d.direction, status: d.status, openDate: d.openDate, closeDate: d.closeDate,
  qty: d.qty, entryPrice: d.entryPrice, exitPrice: d.exitPrice, fees: d.fees,
  pnl: d.pnl, pnlPct: d.pnlPct, overnight: d.overnight,
});

/** Has the user journaled anything on this trade? (Never delete those.) */
const hasJournal = (t: Record<string, unknown>) =>
  ["setup", "entryTimeframe", "contDaily", "cont4h", "cont1h", "triggerLevel", "stopLevel", "targetLevel",
    "plannedRisk", "followedRules", "emotion", "notes", "screenshot", "openTime", "closeTime"].some((k) => t[k] != null && t[k] !== "");

/** Re-groups every stored fill into trades. Journal fields you typed are preserved. */
export async function rebuildTrades() {
  const rows = await prisma.fill.findMany();
  const { trades: drafts, warnings } = groupFills(rows.map(toFill));
  const idByKey = new Map(rows.map((r) => [r.key, r.id]));
  const existing = await prisma.trade.findMany({ where: { source: "csv" } });
  const byOpenKey = new Map(existing.map((t) => [t.openKey, t]));
  const live = new Set(drafts.map((d) => d.openKey));

  await prisma.$transaction(
    async (tx) => {
      for (const d of drafts) {
        const pieces = d.pieces.map((p) => ({ fillId: idByKey.get(p.fillKey)!, role: p.role, qty: p.qty }));
        const found = byOpenKey.get(d.openKey);
        if (found) {
          await tx.trade.update({
            where: { id: found.id },
            data: { ...tradeData(d), fills: { deleteMany: {}, create: pieces } },
          });
        } else {
          await tx.trade.create({
            data: { ...tradeData(d), source: "csv", openKey: d.openKey, fills: { create: pieces } },
          });
        }
      }
      for (const t of existing) {
        if (!live.has(t.openKey!) && !hasJournal(t as unknown as Record<string, unknown>)) {
          await tx.trade.delete({ where: { id: t.id } });
        }
      }
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  return { drafts, warnings };
}

export async function importRobinhoodText(text: string): Promise<ImportSummary> {
  const parsed = parseRobinhoodCsv(text);
  const known = new Set((await prisma.fill.findMany({ select: { key: true } })).map((f) => f.key));
  const fresh = parsed.fills.filter((f) => !known.has(f.key));

  if (fresh.length) {
    await prisma.fill.createMany({
      data: fresh.map((f) => ({
        key: f.key, date: f.date, seq: f.seq, code: f.code, description: f.description,
        instrument: f.instrument, symbol: f.symbol, expiry: f.expiry ?? null, strike: f.strike ?? null,
        side: f.side, qty: f.qty, price: f.price, amount: f.amount, fee: f.fee,
        opens: f.opens, special: f.special ?? null,
      })),
    });
  }

  const { drafts, warnings } = await rebuildTrades();
  return {
    newFills: fresh.length,
    duplicateFills: parsed.fills.length - fresh.length,
    tradesTotal: drafts.length,
    tradesOpen: drafts.filter((d) => d.status === "open").length,
    skipped: parsed.skipped,
    warnings: [...parsed.warnings, ...warnings],
  };
}
