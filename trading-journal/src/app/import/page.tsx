import Link from "next/link";
import { importCsvAction } from "../actions";

export default async function ImportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : (sp[k] as string | undefined));
  const warnings = ([] as string[]).concat(sp.w ?? []);
  const done = one("fills") != null;

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-xl font-semibold">Import Robinhood CSV</h1>

      {one("error") && <p className="rounded bg-red-900/50 p-3 text-sm text-red-200">{one("error")}</p>}
      {done && (
        <div className="card space-y-1 text-sm">
          <p className="font-medium text-emerald-400">Import finished</p>
          <p>{one("fills")} new fills added, {one("dupes")} already imported (skipped).</p>
          <p>{one("trades")} round-trip trades in the journal ({one("open")} still open).</p>
          {one("skipped") && <p className="text-zinc-400">Ignored non-trade rows: {one("skipped")}</p>}
          {warnings.length > 0 && (
            <ul className="list-disc pl-5 text-amber-300">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          )}
          <Link href="/trades" className="btn mt-2 inline-block">View trade log</Link>
        </div>
      )}

      <form action={importCsvAction} className="card space-y-3">
        <label className="block">
          <span>Account activity CSV</span>
          <input type="file" name="file" accept=".csv,text/csv" />
        </label>
        <button className="btn">Import file</button>
      </form>

      <form action={importCsvAction} className="card space-y-2">
        <p className="text-sm text-zinc-300">Just want to look around? Load the made-up sample file (options, stock, scale-outs, an expiry, an overnight hold).</p>
        <input type="hidden" name="useSample" value="1" />
        <button className="btn-ghost">Load sample data</button>
      </form>

      <div className="text-sm text-zinc-400">
        <p className="mb-1 font-medium text-zinc-300">How to export from Robinhood</p>
        <p>Account → Statements &amp; history → Reports → generate an <em>Account activity</em> report (CSV). Importing the same file twice is safe; overlapping files are de-duplicated.</p>
        <p className="mt-2">Trades are grouped flat-to-flat per contract, so scale-ins, partial fills and scale-outs become one trade. Same-day order comes from the file order (newest-first), because the export has no times.</p>
      </div>
    </div>
  );
}
