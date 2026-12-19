import Link from "next/link";
import { getSettings, prisma } from "@/lib/db";
import { contract, money, pct, shortDate } from "@/lib/format";
import { exceededPlannedRisk, formatHold } from "@/lib/pnl";

export const dynamic = "force-dynamic";

export default async function TradesPage() {
  const [trades, settings] = await Promise.all([
    prisma.trade.findMany({ orderBy: [{ openDate: "desc" }, { createdAt: "desc" }] }),
    getSettings(),
  ]);
  const closed = trades.filter((t) => t.status === "closed");
  const total = closed.reduce((s, t) => s + (t.pnl ?? 0), 0);
  const wins = closed.filter((t) => (t.pnl ?? 0) > 0).length;
  const flagged = trades.filter((t) => exceededPlannedRisk(t.pnl, t.plannedRisk ?? settings.maxRiskPerTrade)).length;

  if (!trades.length) {
    return (
      <div className="card text-center">
        <p className="mb-4 text-zinc-300">No trades yet.</p>
        <Link href="/import" className="btn">Import a Robinhood CSV</Link>{" "}
        <Link href="/trades/new" className="btn-ghost">Add one by hand</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold">Trade log</h1>
        <p className="text-sm text-zinc-400">
          {closed.length} closed · {trades.length - closed.length} open · {wins}/{closed.length} winners ·{" "}
          <span className={total < 0 ? "text-red-400" : "text-emerald-400"}>{money(total)}</span>
          {flagged > 0 && <span className="ml-2 rounded bg-red-900/60 px-2 py-0.5 text-red-300">{flagged} past planned risk</span>}
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-800">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="bg-zinc-900 text-left text-xs uppercase text-zinc-400">
            <tr>
              {["Date", "In", "Out", "Ticker", "Qty", "Entry", "Exit", "Fees", "P/L $", "P/L %", "Hold", "Setup", "Rules", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {trades.map((t) => {
              const over = exceededPlannedRisk(t.pnl, t.plannedRisk ?? settings.maxRiskPerTrade);
              return (
                <tr key={t.id} className="hover:bg-zinc-900/70">
                  <td className="px-3 py-2">{shortDate(t.openDate)}</td>
                  <td className="px-3 py-2 text-zinc-400">{t.openTime ?? "—"}</td>
                  <td className="px-3 py-2 text-zinc-400">
                    {t.status === "open" ? <span className="text-amber-400">open</span> : (t.closeTime ?? (t.overnight ? shortDate(t.closeDate) : "—"))}
                  </td>
                  <td className="px-3 py-2 font-medium">
                    <Link href={`/trades/${t.id}`} className="text-emerald-400 hover:underline">{contract(t)}</Link>
                    {t.direction === "short" && <span className="ml-1 text-xs text-zinc-400">short</span>}
                    {t.overnight && <span className="ml-2 rounded bg-indigo-900/60 px-1.5 text-xs text-indigo-300">overnight</span>}
                  </td>
                  <td className="px-3 py-2">{t.qty}</td>
                  <td className="px-3 py-2">{t.entryPrice.toFixed(2)}</td>
                  <td className="px-3 py-2">{t.exitPrice == null ? "—" : t.exitPrice.toFixed(2)}</td>
                  <td className="px-3 py-2 text-zinc-400">{t.fees.toFixed(2)}</td>
                  <td className={`px-3 py-2 font-medium ${(t.pnl ?? 0) < 0 ? "text-red-400" : "text-emerald-400"}`}>{money(t.pnl)}</td>
                  <td className="px-3 py-2 text-zinc-300">{pct(t.pnlPct)}</td>
                  <td className="px-3 py-2 text-zinc-400">{formatHold(t)}</td>
                  <td className="px-3 py-2 text-zinc-300">{t.setup ?? <span className="text-zinc-600">—</span>}</td>
                  <td className="px-3 py-2">{t.followedRules == null ? <span className="text-zinc-600">—</span> : t.followedRules ? "✓" : <span className="text-red-400">✗</span>}</td>
                  <td className="px-3 py-2">
                    {over && <span title="Loss went past planned risk" className="rounded bg-red-900/70 px-2 py-0.5 text-xs text-red-200">past stop</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500">
        &quot;Past stop&quot; = loss bigger than the trade&apos;s planned risk (or your {money(settings.maxRiskPerTrade, false)} max-risk default when none is set).
        Robinhood CSVs have dates but no times — open a trade to add time in/out.
      </p>
    </div>
  );
}
