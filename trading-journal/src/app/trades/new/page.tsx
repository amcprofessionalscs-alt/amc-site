import TradeForm from "@/components/TradeForm";
import { getSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewTrade({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, settings] = await Promise.all([searchParams, getSettings()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Add a trade by hand</h1>
      {error && <p className="rounded bg-red-900/50 p-3 text-sm text-red-200">{error}</p>}
      <TradeForm maxRisk={settings.maxRiskPerTrade} />
    </div>
  );
}
