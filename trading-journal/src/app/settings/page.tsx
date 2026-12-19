import { saveSettingsAction } from "@/app/actions";
import { getSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const [s, sp] = await Promise.all([getSettings(), searchParams]);
  const F = ({ name, label, value, hint, step = "any" }: { name: string; label: string; value: number; hint: string; step?: string }) => (
    <label className="block">
      <span>{label}</span>
      <input name={name} type="number" step={step} min="0" defaultValue={value} required />
      <em className="mt-1 block text-xs not-italic text-zinc-500">{hint}</em>
    </label>
  );
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Settings &amp; guardrails</h1>
      {sp.saved && <p className="rounded bg-emerald-900/50 p-3 text-sm text-emerald-200">Saved.</p>}
      {sp.error && <p className="rounded bg-red-900/50 p-3 text-sm text-red-200">{sp.error}</p>}
      <form action={saveSettingsAction} className="card space-y-4">
        <F name="accountSize" label="Account size $" value={s.accountSize} hint="Starting balance for the equity curve." />
        <F name="maxRiskPerTrade" label="Max risk per trade $" value={s.maxRiskPerTrade} hint="Used for the 'past stop' flag when a trade has no planned risk." />
        <F name="maxDailyLoss" label="Max daily loss $" value={s.maxDailyLoss} hint="Banner turns red when today's net realized loss reaches this. 0 = off." />
        <F name="maxTradesPerDay" label="Max trades per day" value={s.maxTradesPerDay} step="1" hint="Counts trades opened today, including open ones. 0 = off." />
        <div className="grid grid-cols-2 gap-3">
          <F name="weeklyGoalMin" label="Weekly goal min $" value={s.weeklyGoalMin} hint="" />
          <F name="weeklyGoalMax" label="Weekly goal max $" value={s.weeklyGoalMax} hint="" />
        </div>
        <button className="btn">Save settings</button>
      </form>
    </div>
  );
}
