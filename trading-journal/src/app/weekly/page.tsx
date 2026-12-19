import Link from "next/link";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { weeklyReport } from "@/lib/reports";
import { addDays, localToday, weekStart, type Row } from "@/lib/stats";

export const dynamic = "force-dynamic";

const Pick = ({ title, row }: { title: string; row: Row | null }) => (
  <div className="card">
    <p className="text-xs uppercase text-zinc-400">{title}</p>
    {row ? (
      <>
        <p className="text-lg font-semibold">{row.key}</p>
        <p className={row.totalPnl < 0 ? "text-red-400" : "text-emerald-400"}>{money(row.totalPnl)} <span className="text-zinc-400">· {row.trades} trade{row.trades > 1 ? "s" : ""} · {row.winRate}% win</span></p>
      </>
    ) : <p className="text-zinc-500">—</p>}
  </div>
);

export default async function WeeklyPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const sp = await searchParams;
  const anyDate = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : localToday();
  const start = weekStart(anyDate);
  const end = addDays(start, 6);
  const [trades, lessons] = await Promise.all([
    prisma.trade.findMany(),
    prisma.dailyReview.findMany({ where: { date: { gte: start, lte: end }, NOT: { lesson: "" } }, orderBy: { date: "asc" } }),
  ]);
  const r = weeklyReport(trades, start);
  const rb = r.ruleBreak;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Weekly report <span className="text-sm font-normal text-zinc-400">{start} → {end}</span></h1>
        <div className="flex gap-2"><Link className="btn-ghost" href={`/weekly?week=${addDays(start, -7)}`}>←</Link><Link className="btn-ghost" href={`/weekly?week=${addDays(start, 7)}`}>→</Link></div>
      </div>

      <p className="text-sm text-zinc-300">
        {r.summary.trades} closed trades · <span className={r.summary.totalPnl < 0 ? "text-red-400" : "text-emerald-400"}>{money(r.summary.totalPnl)}</span>
        {r.summary.winRate != null && ` · ${r.summary.winRate}% win rate`}{r.summary.profitFactor != null && ` · profit factor ${r.summary.profitFactor}`}
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        <Pick title="Best setup" row={r.bestSetup} />
        <Pick title="Worst setup" row={r.worstSetup} />
        <Pick title="Best ticker" row={r.bestTicker} />
        <Pick title="Worst ticker" row={r.worstTicker} />
      </div>
      <p className="text-xs text-zinc-500">Setups only count trades where you picked a setup.</p>

      <section className="card space-y-1">
        <h2 className="font-medium">Cost of breaking rules</h2>
        <p className={`text-2xl font-semibold ${rb.losses > 0 ? "text-red-400" : ""}`}>{rb.losses > 0 ? `-$${rb.losses.toFixed(2)}` : "$0.00"}</p>
        <p className="text-sm text-zinc-400">
          Lost on {rb.trades} trade{rb.trades === 1 ? "" : "s"} marked &quot;didn&apos;t follow rules&quot;. Net of any wins on those trades: {money(rb.net)}.
        </p>
        {rb.unmarked > 0 && <p className="text-sm text-amber-400">{rb.unmarked} closed trade{rb.unmarked > 1 ? "s" : ""} not marked yes/no, so this may be understated.</p>}
      </section>

      <section className="card">
        <h2 className="mb-2 font-medium">Lessons this week</h2>
        {lessons.length ? (
          <ul className="space-y-1 text-sm">{lessons.map((l) => <li key={l.date}><Link className="text-emerald-400 hover:underline" href={`/review?date=${l.date}`}>{l.date}</Link> — {l.lesson}</li>)}</ul>
        ) : <p className="text-sm text-zinc-500">No daily lessons written yet.</p>}
      </section>
    </div>
  );
}
