import { exceededPlannedRisk } from "./pnl";
import { roundTo } from "./pnl";
import { realized, pnlDate, type StatTrade } from "./stats";

export interface GuardSettings {
  maxRiskPerTrade: number;
  maxDailyLoss: number;
  maxTradesPerDay: number;
}

export interface GuardTrade extends StatTrade {
  plannedRisk: number | null;
}

export interface Warning {
  level: "hit" | "near" | "info";
  text: string;
}

export interface GuardStatus {
  todayLoss: number; // dollars lost today (net realized, never negative)
  todayTrades: number; // trades opened today
  riskBreaches: number; // trades closed today that lost more than planned
  carriedOvernight: number; // open positions opened before today
  warnings: Warning[];
}

/** Compares today's realized loss / trade count with your limits. A limit is "hit" at or beyond it. */
export function evaluateGuardrails(trades: GuardTrade[], s: GuardSettings, today: string): GuardStatus {
  const closedToday = realized(trades).filter((t) => pnlDate(t) === today);
  const net = closedToday.reduce((sum, t) => sum + t.pnl!, 0);
  const todayLoss = roundTo(Math.max(0, -net));
  const todayTrades = trades.filter((t) => t.openDate === today).length;
  const riskBreaches = closedToday.filter((t) => exceededPlannedRisk(t.pnl, t.plannedRisk ?? s.maxRiskPerTrade)).length;
  const carriedOvernight = trades.filter((t) => t.status === "open" && t.openDate < today).length;

  const warnings: Warning[] = [];
  if (s.maxDailyLoss > 0) {
    if (todayLoss >= s.maxDailyLoss) warnings.push({ level: "hit", text: `Daily loss limit hit: -$${todayLoss.toFixed(2)} of $${s.maxDailyLoss}. Stop trading for today.` });
    else if (todayLoss >= s.maxDailyLoss * 0.75) warnings.push({ level: "near", text: `Close to your daily loss limit: -$${todayLoss.toFixed(2)} of $${s.maxDailyLoss}.` });
  }
  if (s.maxTradesPerDay > 0) {
    if (todayTrades >= s.maxTradesPerDay) warnings.push({ level: "hit", text: `Trade limit reached: ${todayTrades} of ${s.maxTradesPerDay} trades today. No more.` });
    else if (todayTrades === s.maxTradesPerDay - 1) warnings.push({ level: "near", text: `One trade left today (${todayTrades} of ${s.maxTradesPerDay}).` });
  }
  if (riskBreaches > 0) warnings.push({ level: "hit", text: `${riskBreaches} trade${riskBreaches > 1 ? "s" : ""} today lost more than planned risk.` });
  if (carriedOvernight > 0) warnings.push({ level: "info", text: `${carriedOvernight} open position${carriedOvernight > 1 ? "s" : ""} carried from a prior day.` });

  return { todayLoss, todayTrades, riskBreaches, carriedOvernight, warnings };
}
