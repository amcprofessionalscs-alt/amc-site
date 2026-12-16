import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteTradeAction } from "@/app/actions";
import TradeForm from "@/components/TradeForm";
import { getSettings, prisma } from "@/lib/db";
import { contract, money, shortDate } from "@/lib/format";
import { actualLoss, exceededPlannedRisk } from "@/lib/pnl";

export const dynamic = "force-dynamic";

export default async function TradePage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  const [{ id }, sp, settings] = await Promise.all([params, searchParams, getSettings()]);
  const trade = await prisma.trade.findUnique({
    where: { id },
    include: { fills: { include: { fill: true }, orderBy: { fill: { seq: "asc" } } } },
  });
  if (!trade) notFound();

  const planned = trade.plannedRisk ?? settings.maxRiskPerTrade;
  const over = exceededPlannedRisk(trade.pnl, planned);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href="/trades" className="text-xs text-zinc-400 hover:underline">← Trade log</Link>
          <h1 className="text-xl font-semibold">{contract(trade)} <span className="text-sm font-normal text-zinc-400">{shortDate(trade.openDate)}</span></h1>
          <p className={`text-lg ${(trade.pnl ?? 0) < 0 ? "text-red-400" : "text-emerald-400"}`}>{money(trade.pnl)}</p>
        </div>
        <form action={deleteTradeAction}>
          <input type="hidden" name="id" value={trade.id} />
          <button className="btn-ghost text-red-300">Delete</button>
        </form>
      </div>

      {sp.saved && <p className="rounded bg-emerald-900/50 p-3 text-sm text-emerald-200">Saved.</p>}
      {sp.error && <p className="rounded bg-red-900/50 p-3 text-sm text-red-200">{sp.error}</p>}
      {over && (
        <p className="rounded bg-red-900/50 p-3 text-sm text-red-200">
          Loss of {money(actualLoss(trade.pnl), false)} went past the planned risk of {money(planned, false)}
          {trade.plannedRisk == null && " (your default max risk — set a planned risk below if this one was different)"}.
        </p>
      )}

      <TradeForm trade={trade} maxRisk={settings.maxRiskPerTrade} />

      {trade.fills.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-medium">Fills in this trade</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-zinc-400"><tr><th>Date</th><th>Action</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
            <tbody>
              {trade.fills.map((tf) => (
                <tr key={tf.id} className="border-t border-zinc-800">
                  <td className="py-1">{shortDate(tf.fill.date)}</td>
                  <td>{tf.fill.code} <span className="text-zinc-500">({tf.role})</span></td>
                  <td>{tf.qty}</td><td>{tf.fill.price.toFixed(2)}</td><td>{money(tf.fill.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
