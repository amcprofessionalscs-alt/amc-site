# Trading Journal

Private, local-only journal for options/stock day trades (TheStrat fields included). Next.js + TypeScript +
Tailwind + SQLite (Prisma). No accounts, no paid services, no broker connection — it only reads files you give it.

## Run it

```bash
cd trading-journal
npm install        # also generates the Prisma client
npm run dev        # creates the SQLite DB on first run, serves http://127.0.0.1:3100
npm test           # round-trip grouping + P/L math
```

Your data lives in `prisma/journal.db` and `data/screenshots/` (both git-ignored). The server only listens on
127.0.0.1, so nothing on your network can reach it.

## Step 1 — what to check

1. Open http://127.0.0.1:3100/import → **Load sample data**. Expect: 17 new fills, 8 trades (1 open), ignored `CDIV`/`ACH` rows.
2. Load it again → 0 new fills, 17 already imported (re-importing is safe).
3. **Trade log** should show (sample is fictional):
   - `SPY 12/07 600C` — bought 3, sold 2 + 1 → one trade, **+$34.88**, fees $0.12
   - `NVDA 12/11 180C` twice on 12/10 → two separate trades, **-$50.04** and **+$59.96**
   - `SPY 12/11 598P` bought 12/9, sold 12/10 → tagged **overnight**
   - `AMD 12/11 140C` expired worthless → **-$30.02**
   - `TSLA` 2+1 shares scaled in → one trade, **+$10.50**; the later `TSLA` buy shows **open**
   - `QQQ`, `AMD`, one `NVDA` show a red **past stop** badge (loss bigger than the $20 default max risk)
4. Click a trade → add setup, times, rules, emotion, notes, screenshot → save. Re-import the sample: your journal fields stay.
5. **Add trade** → enter one by hand; P/L and the past-stop flag are computed on save.

## Robinhood export notes

- Supported: the *Account activity* CSV (Account → Statements & history → Reports). Columns used: Activity Date,
  Instrument, Description, Trans Code, Quantity, Price, Amount. Other rows (ACH, dividends, interest…) are ignored.
- The export has **dates only, no times**. Same-day order comes from file order (newest first). Time in/out and hold
  time are entered by hand on each trade.
- Fees are derived as the gap between `price × qty` and the `Amount` Robinhood charged.
- A sell/close with no open position in the file (you bought before the export's start date) is ignored with a warning.
- I could not test against a real export (none provided) — the sample mirrors the documented column layout. If your
  file imports with warnings or odd numbers, send me a redacted copy.

## Step 2 — Dashboard (`/dashboard`)

Check with the sample loaded (7 closed trades): total **+$80.16**, win rate **57.1%** (4W/3L), avg win **$48.82**,
avg loss **$38.37**, profit factor **1.70**, expectancy **+$11.45**. Equity curve starts at your account size ($400).
Breakdowns: setup, ticker, time of day, day of week, rules followed vs broken. Setup / time-of-day / rules show
"(no setup)" / "No time entered" / "Not marked" until you journal trades. The weekly goal bar (Mon–Sun, default
$20–$40) is editable on the dashboard. "First 30 min" = time in 09:30–09:59, so type times in market time.
Daily P/L and the weekly goal count a trade on the day it **closed**; day-of-week uses the day it **opened**.

## Step 3 — Guardrails (`/settings`)

Set account size (default $400), max risk per trade ($20), max daily loss ($40), max trades per day (3) and the weekly
goal. A banner on every page warns when **today's** net realized loss or trade count reaches a limit (amber at 75% of the
loss limit / one trade left, red at the limit), when a trade lost more than its planned risk, and when a position is
carried from a prior day. A limit of 0 turns that rule off. Check: add two manual trades today that lose $30 and $10 —
the banner goes red. The dashboard has an **Overnight holds vs intraday** table so overnight P/L is reported separately.

## Step 4 — Reviews and export

- **Daily review** (`/review`, any date): that day's trades, P/L, rules broken, past-stop trades, and one lesson (saved per day).
- **Weekly report** (`/weekly`, Mon–Sun): best/worst setup, best/worst ticker, **cost of breaking rules** (dollars lost on
  trades marked "didn't follow rules"; it also shows the net, and warns when closed trades are unmarked so you know it may be
  understated), plus the week's lessons. Setups only count trades where you picked a setup.
- **Export** (`/export`): CSV of trades (all fields), raw fills, and daily reviews. Text cells starting with `=`, `+`, `-`, `@`
  get a leading `'` so spreadsheets can't run them as formulas.

Check with the sample: mark QQQ "didn't follow rules" and SPY 600C "followed", then `/weekly?week=2026-12-07` shows
rule-break cost -$35.04, best ticker SPY +$124.80. `/review?date=2026-12-07` shows day P/L -$0.16 (SPY +$34.88, QQQ -$35.04).

## Fresh Windows laptop

Open PowerShell (normal, not admin) and paste:

```powershell
irm https://raw.githubusercontent.com/amcprofessionalscs-alt/amc-site/claude/kind-shannon-9azukv/trading-journal/windows/setup.ps1 | iex
```

It installs Git and Node.js (via winget), downloads the journal to `%USERPROFILE%\TradingJournal`, runs `npm install`, and puts
**Start Journal** and **Backup Journal** icons on the Desktop. Re-running it updates the app and leaves your data alone.
