import { prisma } from "@/lib/db";
import { toCsv } from "@/lib/csvWrite";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const type = new URL(req.url).searchParams.get("type");
  let body: string;

  if (type === "trades") {
    const rows = await prisma.trade.findMany({ orderBy: [{ openDate: "asc" }, { createdAt: "asc" }] });
    body = toCsv(
      ["date_in", "time_in", "date_out", "time_out", "ticker", "instrument", "expiry", "strike", "direction", "status", "qty", "entry", "exit",
        "fees", "pnl", "pnl_pct", "overnight", "setup", "entry_timeframe", "daily_continuity", "4h_continuity", "1h_continuity",
        "trigger", "stop", "target", "planned_risk", "followed_rules", "emotion", "notes", "screenshot", "source"],
      rows.map((t) => [t.openDate, t.openTime, t.closeDate, t.closeTime, t.symbol, t.instrument, t.expiry, t.strike, t.direction, t.status,
        t.qty, t.entryPrice, t.exitPrice, t.fees, t.pnl, t.pnlPct, t.overnight, t.setup, t.entryTimeframe, t.contDaily, t.cont4h, t.cont1h,
        t.triggerLevel, t.stopLevel, t.targetLevel, t.plannedRisk, t.followedRules, t.emotion, t.notes, t.screenshot, t.source]),
    );
  } else if (type === "fills") {
    const rows = await prisma.fill.findMany({ orderBy: [{ date: "asc" }, { seq: "asc" }] });
    body = toCsv(
      ["date", "code", "ticker", "instrument", "expiry", "strike", "side", "qty", "price", "amount", "fee", "description"],
      rows.map((f) => [f.date, f.code, f.symbol, f.instrument, f.expiry, f.strike, f.side, f.qty, f.price, f.amount, f.fee, f.description]),
    );
  } else if (type === "reviews") {
    const rows = await prisma.dailyReview.findMany({ orderBy: { date: "asc" } });
    body = toCsv(["date", "lesson"], rows.map((r) => [r.date, r.lesson]));
  } else {
    return new Response("type must be trades, fills or reviews", { status: 400 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="journal-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
