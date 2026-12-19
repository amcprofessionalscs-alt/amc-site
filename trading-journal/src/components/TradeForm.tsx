import type { Trade } from "@prisma/client";
import { saveTradeAction } from "@/app/actions";
import { CONTINUITY, EMOTIONS, ENTRY_TIMEFRAMES, INSTRUMENTS, SETUPS } from "@/lib/constants";

function Select({ name, options, value, blank = "—" }: { name: string; options: readonly string[]; value?: string | null; blank?: string }) {
  return (
    <select name={name} defaultValue={value ?? ""}>
      <option value="">{blank}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

const Field = ({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className}`}><span>{label}</span>{children}</label>
);

export default function TradeForm({ trade, maxRisk }: { trade?: Trade | null; maxRisk: number }) {
  const locked = trade?.source === "csv"; // price/size/P&L come from the broker file
  const d = (k: keyof Trade) => (trade?.[k] ?? "") as string | number;

  return (
    <form action={saveTradeAction} encType="multipart/form-data" className="space-y-6">
      {trade && <input type="hidden" name="id" value={trade.id} />}

      <section className="card space-y-3">
        <h2 className="font-medium">Execution {locked && <span className="text-xs font-normal text-zinc-400">(from your imported CSV — re-import keeps it in sync)</span>}</h2>
        {locked ? (
          <p className="text-sm text-zinc-300">
            {trade!.symbol} {trade!.instrument !== "stock" && `${trade!.expiry} ${trade!.strike} ${trade!.instrument}`} · {trade!.qty} @ {trade!.entryPrice.toFixed(2)} → {trade!.exitPrice?.toFixed(2) ?? "open"} · fees {trade!.fees.toFixed(2)}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Ticker"><input name="symbol" defaultValue={d("symbol")} required /></Field>
            <Field label="Instrument">
              <select name="instrument" defaultValue={trade?.instrument ?? "stock"}>{INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}</select>
            </Field>
            <Field label="Direction">
              <select name="direction" defaultValue={trade?.direction ?? "long"}><option>long</option><option>short</option></select>
            </Field>
            <Field label="Contracts / shares"><input name="qty" type="number" step="any" defaultValue={d("qty")} required /></Field>
            <Field label="Expiry (options)"><input name="expiry" type="date" defaultValue={d("expiry")} /></Field>
            <Field label="Strike (options)"><input name="strike" type="number" step="any" defaultValue={d("strike")} /></Field>
            <Field label="Entry price"><input name="entryPrice" type="number" step="any" defaultValue={d("entryPrice")} required /></Field>
            <Field label="Exit price"><input name="exitPrice" type="number" step="any" defaultValue={d("exitPrice")} /></Field>
            <Field label="Date in"><input name="openDate" type="date" defaultValue={d("openDate")} required /></Field>
            <Field label="Date out"><input name="closeDate" type="date" defaultValue={d("closeDate")} /></Field>
            <Field label="Fees $ (total)"><input name="fees" type="number" step="any" defaultValue={trade ? trade.fees : 0} /></Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {locked && <input type="hidden" name="_" value="" />}
          <Field label="Time in (HH:MM)"><input name="openTime" type="time" defaultValue={d("openTime")} /></Field>
          <Field label="Time out (HH:MM)"><input name="closeTime" type="time" defaultValue={d("closeTime")} /></Field>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-medium">TheStrat</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Setup"><Select name="setup" options={SETUPS} value={trade?.setup} /></Field>
          <Field label="Entry timeframe"><Select name="entryTimeframe" options={ENTRY_TIMEFRAMES} value={trade?.entryTimeframe} /></Field>
          <Field label="Daily continuity"><Select name="contDaily" options={CONTINUITY} value={trade?.contDaily} /></Field>
          <Field label="4H continuity"><Select name="cont4h" options={CONTINUITY} value={trade?.cont4h} /></Field>
          <Field label="1H continuity"><Select name="cont1h" options={CONTINUITY} value={trade?.cont1h} /></Field>
          <Field label="Trigger level"><input name="triggerLevel" type="number" step="any" defaultValue={d("triggerLevel")} /></Field>
          <Field label="Stop level"><input name="stopLevel" type="number" step="any" defaultValue={d("stopLevel")} /></Field>
          <Field label="Target"><input name="targetLevel" type="number" step="any" defaultValue={d("targetLevel")} /></Field>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-medium">Risk &amp; discipline</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label={`Planned risk $ (blank = $${maxRisk} default)`}>
            <input name="plannedRisk" type="number" step="any" defaultValue={d("plannedRisk")} />
          </Field>
          <Field label="Followed my rules?">
            <select name="followedRules" defaultValue={trade?.followedRules == null ? "" : trade.followedRules ? "yes" : "no"}>
              <option value="">—</option><option value="yes">Yes</option><option value="no">No</option>
            </select>
          </Field>
          <Field label="Emotion"><Select name="emotion" options={EMOTIONS} value={trade?.emotion} /></Field>
        </div>
        <Field label="Notes"><textarea name="notes" rows={4} defaultValue={d("notes")} /></Field>
        <Field label="Chart screenshot (PNG/JPG/WEBP/GIF, ≤10 MB)"><input type="file" name="screenshot" accept="image/*" /></Field>
        {trade?.screenshot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/screenshots/${trade.screenshot}`} alt="Chart screenshot" className="max-h-96 rounded border border-zinc-800" />
        )}
      </section>

      <button className="btn">Save trade</button>
    </form>
  );
}
