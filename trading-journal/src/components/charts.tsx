import { money } from "@/lib/format";
import { monthGrid, type CurvePoint, type Row } from "@/lib/stats";

export function EquityCurve({ points, start }: { points: CurvePoint[]; start: number }) {
  if (!points.length) return <p className="text-sm text-zinc-500">No closed trades yet.</p>;
  const W = 640, H = 200, P = 8;
  const ys = [start, ...points.map((p) => p.equity)];
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const x = (i: number) => P + (i / Math.max(1, ys.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - lo) / span) * (H - 2 * P);
  const path = ys.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const up = ys[ys.length - 1] >= start;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Equity curve">
      <line x1={P} x2={W - P} y1={y(start)} y2={y(start)} stroke="#52525b" strokeDasharray="4 4" />
      <path d={path} fill="none" stroke={up ? "#34d399" : "#f87171"} strokeWidth="2" />
      {ys.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r="3" fill={up ? "#34d399" : "#f87171"}>
          <title>{i === 0 ? `Start $${start}` : `${points[i - 1].date}: $${v.toFixed(2)} (${money(points[i - 1].pnl)})`}</title>
        </circle>
      ))}
      <text x={P} y={12} fontSize="10" fill="#a1a1aa">${hi.toFixed(2)}</text>
      <text x={P} y={H - 2} fontSize="10" fill="#a1a1aa">${lo.toFixed(2)}</text>
    </svg>
  );
}

function cellColor(pnl: number | undefined, maxAbs: number) {
  if (pnl == null) return "rgb(39 39 42 / 0.5)";
  if (pnl === 0) return "#52525b";
  const a = 0.25 + 0.75 * Math.min(1, Math.abs(pnl) / maxAbs);
  return pnl > 0 ? `rgb(52 211 153 / ${a})` : `rgb(248 113 113 / ${a})`;
}

export function Heatmap({ daily, months }: { daily: Map<string, { pnl: number; trades: number }>; months: { year: number; month: number }[] }) {
  const maxAbs = Math.max(1, ...[...daily.values()].map((d) => Math.abs(d.pnl)));
  return (
    <div className="flex flex-wrap gap-6">
      {months.map(({ year, month }) => (
        <div key={`${year}-${month}`}>
          <p className="mb-1 text-sm text-zinc-300">{new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-zinc-500">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
            {monthGrid(year, month).flat().map((d, i) => {
              if (!d) return <span key={i} />;
              const v = daily.get(d);
              return (
                <span key={i} title={v ? `${d}: ${money(v.pnl)} (${v.trades} trades)` : `${d}: no trades`}
                  className="flex h-8 w-8 items-center justify-center rounded text-zinc-200" style={{ background: cellColor(v?.pnl, maxAbs) }}>
                  {Number(d.slice(8))}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function BreakdownTable({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="card">
      <h3 className="mb-2 font-medium">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-zinc-500">No data yet.</p> : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-zinc-400"><tr><th className="py-1">&nbsp;</th><th>Trades</th><th>Win %</th><th>Avg</th><th className="text-right">P/L</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-zinc-800">
                <td className="py-1 pr-2">{r.key}</td>
                <td>{r.trades}</td>
                <td>{r.winRate == null ? "—" : `${r.winRate}%`}</td>
                <td className="text-zinc-400">{money(r.expectancy)}</td>
                <td className={`text-right font-medium ${r.totalPnl < 0 ? "text-red-400" : "text-emerald-400"}`}>{money(r.totalPnl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
