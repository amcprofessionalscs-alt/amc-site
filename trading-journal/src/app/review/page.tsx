import Link from "next/link";
import { saveReviewAction } from "@/app/actions";
import { getSettings, prisma } from "@/lib/db";
import { contract, money, pct } from "@/lib/format";
import { exceededPlannedRisk } from "@/lib/pnl";
import { addDays, localToday, pnlDate, summarize } from "@/lib/stats";
import { tradesForDay } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ date?: string; saved?: string }> }) {
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : localToday();
  const [all, settings, review] = await Promise.all([
    prisma.trade.findMany({ orderBy: [{ openTime: "asc" }, { createdAt: "asc" }] }),
    getSettings(),
    prisma.dailyReview.findUnique({ where: { date } }),
  ]);
  const day = tradesForDay(all, date);
  const s = summarize(day.filter((t) => pnlDate(t) === date));
  const broken = day.filter((t) => t.followedRules === false);
  const unmarked = day.filter((t) => t.status === "closed" && t.followedRules == null).length;
  const pastStop = day.filter((t) => exceededPlannedRisk(t.pnl, t.plannedRisk ?? settings.maxRiskPerTrade));

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Daily review</h1>
        <div className="flex items-center gap-2 text-sm">
          <Link className="btn-ghost" href={`/review?date=${addDays(date, -1)}`}>←</Link>
          <form className="flex gap-2"><input type="date" name="date" defaultValue={date} className="w-40" /><button className="btn-ghost">Go</button></form>
          <Link className="btn-ghost" href={`/review?date=${addDays(date, 1)}`}>→</Link>
        </div>
      </div>
      {sp.saved && <p className="rounded bg-emerald-900/50 p-3 text-sm text-emerald-200">Saved.</p>}

      <div className="grid grid-cols-3 gap-3">
        <div className="card"><p className="text-xs uppercase text-zinc-400">Day P/L</p><p className={`text-xl font-semibold ${s.totalPnl < 0 ? "text-red-400" : "text-emerald-400"}`}>{money(s.totalPnl)}</p></div>
        <div className="card"><p className="text-xs uppercase text-zinc-400">Trades</p><p className="text-xl font-semibold">{day.length}</p><p className="text-xs text-zinc-500">limit {settings.maxTradesPerDay || "off"}</p></div>
        <div className="card"><p className="text-xs uppercase text-zinc-400">Rules broken</p><p className={`text-xl font-semibold ${broken.length ? "text-red-400" : ""}`}>{broken.length}</p>{unmarked > 0 && <p className="text-xs text-amber-400">{unmarked} not marked</p>}</div>
      </div>

      <section className="card">
        <h2 className="mb-2 font-medium">Trades</h2>
        {day.length === 0 ? <p className="text-sm text-zinc-500">No trades on this day.</p> : (
          <ul className="divide-y divide-zinc-800 text-sm">
            {day.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-3 py-2">
                <Link href={`/trades/${t.id}`} className="font-medium text-emerald-400 hover:underline">{contract(t)}</Link>
                <span className={(t.pnl ?? 0) < 0 ? "text-red-400" : "text-emerald-400"}>{t.status === "open" ? "open" : `${money(t.pnl)} (${pct(t.pnlPct)})`}</span>
                <span className="text-zinc-400">{t.setup ?? "no setup"}</span>
                {t.emotion && <span className="rounded bg-zinc-800 px-1.5 text-xs">{t.emotion}</span>}
                {t.followedRules === false && <span className="rounded bg-red-900/60 px-1.5 text-xs text-red-200">broke rules</span>}
                {pastStop.includes(t) && <span className="rounded bg-red-900/70 px-1.5 text-xs text-red-200">past stop</span>}
                {t.notes && <p className="w-full text-zinc-400">{t.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={saveReviewAction} className="card space-y-2">
        <input type="hidden" name="date" value={date} />
        <label className="block"><span>One lesson from this day</span>
          <textarea name="lesson" rows={3} maxLength={2000} defaultValue={review?.lesson ?? ""} placeholder="What will I do differently tomorrow?" />
        </label>
        <button className="btn">Save review</button>
      </form>
    </div>
  );
}
