import { getSettings, prisma } from "@/lib/db";
import { evaluateGuardrails } from "@/lib/guardrails";
import { localToday } from "@/lib/stats";

const STYLE = {
  hit: "bg-red-900/70 border-red-700 text-red-100",
  near: "bg-amber-900/60 border-amber-700 text-amber-100",
  info: "bg-indigo-900/50 border-indigo-700 text-indigo-100",
};

/** Shown on every page when today's loss or trade count reaches a limit. */
export default async function GuardBanner() {
  const [trades, settings] = await Promise.all([prisma.trade.findMany(), getSettings()]);
  const { warnings } = evaluateGuardrails(trades, settings, localToday());
  if (!warnings.length) return null;
  return (
    <div className="space-y-1">
      {warnings.map((w) => (
        <p key={w.text} role="alert" className={`border-b px-4 py-2 text-center text-sm font-medium ${STYLE[w.level]}`}>{w.text}</p>
      ))}
    </div>
  );
}
