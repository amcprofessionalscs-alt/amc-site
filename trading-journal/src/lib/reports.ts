import { roundTo } from "./pnl";
import { addDays, groupBy, pnlDate, realized, summarize, weekStart, type Row, type StatTrade, type Summary } from "./stats";

export interface RuleBreak {
  trades: number; // closed trades marked "didn't follow rules"
  losses: number; // dollars lost on those trades (the cost of breaking rules)
  net: number; // their net P/L (wins on broken-rule trades offset the cost)
  unmarked: number; // closed trades with no yes/no, so this report may undercount
}

export interface WeeklyReport {
  start: string;
  end: string;
  summary: Summary;
  bestSetup: Row | null;
  worstSetup: Row | null;
  bestTicker: Row | null;
  worstTicker: Row | null;
  ruleBreak: RuleBreak;
}

export const ruleBreakCost = (ts: StatTrade[]): RuleBreak => {
  const r = realized(ts);
  const broken = r.filter((t) => t.followedRules === false);
  return {
    trades: broken.length,
    losses: roundTo(broken.filter((t) => t.pnl! < 0).reduce((s, t) => s - t.pnl!, 0)),
    net: roundTo(broken.reduce((s, t) => s + t.pnl!, 0)),
    unmarked: r.filter((t) => t.followedRules == null).length,
  };
};

/** First and last by P/L. With a single row there is no "worst". */
const extremes = (rows: Row[]) => ({
  best: rows[0] ?? null,
  worst: rows.length > 1 ? rows[rows.length - 1] : null,
});

/** Mon–Sun report for the week containing `date`. Trades count on the day they closed. */
export function weeklyReport(trades: StatTrade[], date: string): WeeklyReport {
  const start = weekStart(date);
  const end = addDays(start, 6);
  const inWeek = realized(trades).filter((t) => pnlDate(t) >= start && pnlDate(t) <= end);
  const withSetup = inWeek.filter((t) => t.setup);
  const setups = extremes(groupBy(withSetup, (t) => t.setup!));
  const tickers = extremes(groupBy(inWeek, (t) => t.symbol));
  return {
    start, end,
    summary: summarize(inWeek),
    bestSetup: setups.best, worstSetup: setups.worst,
    bestTicker: tickers.best, worstTicker: tickers.worst,
    ruleBreak: ruleBreakCost(inWeek),
  };
}

/** Trades that belong on a day's review: opened that day or closed that day. */
export const tradesForDay = <T extends StatTrade>(trades: T[], date: string) =>
  trades.filter((t) => t.openDate === date || t.closeDate === date);
