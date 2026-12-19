import Link from "next/link";
import { saveGoalAction } from "@/app/actions";
import { BreakdownTable, EquityCurve, Heatmap } from "@/components/charts";
import { getSettings, prisma } from "@/lib/db";
import { money } from "@/lib/format";
import {
  dailyPnl, equityCurve, groupBy, localToday, rulesLabel, summarize, timeOfDay, weekPnl, weekday, WEEKDAY_ORDER,
} from "@/lib/stats";

export const dynamic = "force-dynamic";

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "good" | "bad"; hint?: string }) {
  return (
    <div className="card">
      <p className="text-xs uppercase tracking-wide text-zinc-400">{label}</p>
      <p className={`text-2xl font-semibold ${tone === "good" ? "text-emerald-400" : tone === "bad" ? "text-red-400" : ""}`}>{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ goalError?: string }> }) {
  const [trades, settings, sp] = await Promise.all([prisma.trade.findMany(), getSettings(), searchParams]);
  if (!trades.length) {
    return <div className="card text-center"><p className="mb-3 text-zinc-300">Nothing to chart yet.</p><Link href="/import" className="btn">Import trades</Link></div>;
  }

  const s = summarize(trades);
  const curve = equityCurve(trades, settings.accountSize);
  const daily = dailyPnl(trades);
  const today = localToday();
  const wk = weekPnl(trades, today);
  const [ty, tm] = today.split("-").map(Number);
  const months = [2, 1, 0].map((back) => {
    const d = new Date(Date.UTC(ty, tm - 1 - back, 1));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
  });
  const goalPct = (v: number) => Math.max(0, Math.min(100, (v / settings.weeklyGoalMax) * 100));
  const goalMsg = wk.pnl >= settings.weeklyGoalMax ? "Top of the goal range — consider stopping for the week."
    : wk.pnl >= settings.weeklyGoalMin ? "Inside your goal range." : wk.pnl < 0 ? "Down this week — protect capital." : "Building toward the minimum.";

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Total P/L" value={money(s.totalPnl)} tone={s.totalPnl < 0 ? "bad" : "good"} hint={`${s.trades} closed trades`} />
        <Stat label="Win rate" value={s.winRate == null ? "—" : `${s.winRate}%`} hint={`${s.wins}W / ${s.losses}L${s.breakeven ? ` / ${s.breakeven} BE` : ""}`} />
        <Stat label="Avg win" value={money(s.avgWin)} tone="good" />
        <Stat label="Avg loss" value={s.avgLoss == null ? "—" : `-$${s.avgLoss.toFixed(2)}`} tone="bad" />
        <Stat label="Profit factor" value={s.profitFactor == null ? (s.wins ? "∞" : "—") : s.profitFactor.toFixed(2)} hint="gross wins ÷ gross losses" />
        <Stat label="Expectancy" value={money(s.expectancy)} tone={(s.expectancy ?? 0) < 0 ? "bad" : "good"} hint="avg $ per trade" />
      </div>

      <section className="card space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-medium">This week <span className="text-xs font-normal text-zinc-400">{wk.start} → {wk.end}</span></h2>
          <p className={wk.pnl < 0 ? "text-red-400" : "text-emerald-400"}>{money(wk.pnl)} <span className="text-zinc-400">of ${settings.weeklyGoalMin}–${settings.weeklyGoalMax} goal · {wk.trades} trades</span></p>
        </div>
        <div className="relative h-3 rounded bg-zinc-800">
          <div className={`h-3 rounded ${wk.pnl < 0 ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${goalPct(wk.pnl)}%` }} />
          <div className="absolute top-0 h-3 w-0.5 bg-amber-400" style={{ left: `${goalPct(settings.weeklyGoalMin)}%` }} title="Minimum goal" />
        </div>
        <p className="text-xs text-zinc-400">{goalMsg}</p>
        <form action={saveGoalAction} className="flex flex-wrap items-end gap-2 pt-1">
          <label className="w-28"><span>Goal min $</span><input name="weeklyGoalMin" type="number" step="any" defaultValue={settings.weeklyGoalMin} /></label>
          <label className="w-28"><span>Goal max $</span><input name="weeklyGoalMax" type="number" step="any" defaultValue={settings.weeklyGoalMax} /></label>
          <button className="btn-ghost">Save goal</button>
          {sp.goalError && <span className="text-sm text-red-300">Max must be at least the min.</span>}
        </form>
      </section>

      <section className="card">
        <h2 className="mb-2 font-medium">Equity curve <span className="text-xs font-normal text-zinc-400">starting at ${settings.accountSize}</span></h2>
        <EquityCurve points={curve} start={settings.accountSize} />
      </section>

      <section className="card">
        <h2 className="mb-3 font-medium">Daily P/L</h2>
        <Heatmap daily={daily} months={months} />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <BreakdownTable title="By setup" rows={groupBy(trades, (t) => t.setup ?? "(no setup)")} />
        <BreakdownTable title="By ticker" rows={groupBy(trades, (t) => t.symbol)} />
        <BreakdownTable title="By time of day" rows={groupBy(trades, timeOfDay, ["First 30 min", "Rest of day", "No time entered"])} />
        <BreakdownTable title="By day of week (opened)" rows={groupBy(trades, (t) => weekday(t.openDate), WEEKDAY_ORDER)} />
        <BreakdownTable title="Overnight holds vs intraday" rows={groupBy(trades, (t) => (t.overnight ? "Overnight holds" : "Intraday"), ["Intraday", "Overnight holds"])} />
        <BreakdownTable title="Rules followed vs broken" rows={groupBy(trades, rulesLabel, ["Followed rules", "Broke rules", "Not marked"])} />
      </div>
    </div>
  );
}
