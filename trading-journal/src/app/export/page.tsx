export default function ExportPage() {
  const items = [
    ["trades", "Trades", "Every trade with all journal fields (setup, continuity, levels, risk, rules, emotion, notes)."],
    ["fills", "Raw fills", "Every imported broker execution line."],
    ["reviews", "Daily reviews", "Your one-lesson-a-day notes."],
  ];
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Export to CSV</h1>
      <p className="text-sm text-zinc-400">Files download straight from your computer. Screenshots stay in <code>data/screenshots/</code>.</p>
      {items.map(([type, name, desc]) => (
        <div key={type} className="card flex items-center justify-between gap-4">
          <div><p className="font-medium">{name}</p><p className="text-sm text-zinc-400">{desc}</p></div>
          <a className="btn shrink-0" href={`/api/export?type=${type}`}>Download</a>
        </div>
      ))}
    </div>
  );
}
