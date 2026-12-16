"use server";

import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { importRobinhoodText } from "@/lib/import";
import { computeManualPnl, type Direction, type Instrument } from "@/lib/pnl";

const SHOTS = path.join(process.cwd(), "data", "screenshots");

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
};
const num = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v == null) return null;
  const n = Number(v.replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export async function importCsvAction(fd: FormData) {
  let text: string;
  const file = fd.get("file");
  if (fd.get("useSample")) {
    text = await readFile(path.join(process.cwd(), "sample", "robinhood_sample.csv"), "utf8");
  } else if (file instanceof File && file.size > 0) {
    text = await file.text();
  } else {
    redirect("/import?error=Choose%20a%20CSV%20file%20first.");
  }
  const s = await importRobinhoodText(text);
  revalidatePath("/trades");
  const q = new URLSearchParams({
    fills: String(s.newFills), dupes: String(s.duplicateFills), trades: String(s.tradesTotal), open: String(s.tradesOpen),
    skipped: Object.entries(s.skipped).map(([k, v]) => `${k}×${v}`).join(", "),
  });
  s.warnings.slice(0, 8).forEach((w) => q.append("w", w));
  redirect(`/import?${q}`);
}

async function saveScreenshot(file: File): Promise<string | null> {
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[file.type];
  if (!ext || file.size > 10 * 1024 * 1024) return null;
  await mkdir(SHOTS, { recursive: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await writeFile(path.join(SHOTS, name), Buffer.from(await file.arrayBuffer()));
  return name;
}

export async function saveTradeAction(fd: FormData) {
  const id = str(fd, "id");
  const back = id ? `/trades/${id}` : "/trades/new";
  const fail = (m: string) => redirect(`${back}?error=${encodeURIComponent(m)}`);

  const existing = id ? await prisma.trade.findUnique({ where: { id } }) : null;
  if (id && !existing) fail("That trade no longer exists.");

  // Journal fields: editable on every trade.
  const journal = {
    openTime: str(fd, "openTime"), closeTime: str(fd, "closeTime"),
    setup: str(fd, "setup"), entryTimeframe: str(fd, "entryTimeframe"),
    contDaily: str(fd, "contDaily"), cont4h: str(fd, "cont4h"), cont1h: str(fd, "cont1h"),
    triggerLevel: num(fd, "triggerLevel"), stopLevel: num(fd, "stopLevel"), targetLevel: num(fd, "targetLevel"),
    plannedRisk: num(fd, "plannedRisk"),
    followedRules: ({ yes: true, no: false } as Record<string, boolean>)[str(fd, "followedRules") ?? ""] ?? null,
    emotion: str(fd, "emotion"), notes: str(fd, "notes"),
  };

  let screenshot = existing?.screenshot ?? null;
  const shot = fd.get("screenshot");
  if (shot instanceof File && shot.size > 0) {
    const saved = await saveScreenshot(shot);
    if (!saved) fail("Screenshot must be a PNG, JPG, WEBP or GIF under 10 MB.");
    if (screenshot) await unlink(path.join(SHOTS, screenshot)).catch(() => {});
    screenshot = saved;
  }

  let computed = {};
  if (!existing || existing.source === "manual") {
    const symbol = str(fd, "symbol")?.toUpperCase();
    const instrument = (str(fd, "instrument") ?? "stock") as Instrument;
    const direction = (str(fd, "direction") ?? "long") as Direction;
    const openDate = str(fd, "openDate");
    const closeDate = str(fd, "closeDate");
    const qty = num(fd, "qty");
    const entryPrice = num(fd, "entryPrice");
    const exitPrice = num(fd, "exitPrice");
    const fees = num(fd, "fees") ?? 0;
    if (!symbol || !openDate || !qty || qty <= 0 || entryPrice == null) fail("Ticker, date in, contracts/shares and entry price are required.");
    const closed = exitPrice != null && closeDate != null;
    const result = closed
      ? computeManualPnl({ instrument, direction, qty: qty!, entryPrice: entryPrice!, exitPrice: exitPrice!, fees })
      : { pnl: null, pnlPct: null };
    computed = {
      symbol: symbol!, instrument, direction, openDate: openDate!, closeDate: closed ? closeDate : null,
      qty: qty!, entryPrice: entryPrice!, exitPrice: closed ? exitPrice : null, fees,
      expiry: instrument === "stock" ? null : str(fd, "expiry"), strike: instrument === "stock" ? null : num(fd, "strike"),
      status: closed ? "closed" : "open", pnl: result.pnl, pnlPct: result.pnlPct,
      overnight: closed ? closeDate !== openDate : false,
    };
  }

  const data = { ...computed, ...journal, screenshot };
  const saved = existing
    ? await prisma.trade.update({ where: { id: existing.id }, data })
    : await prisma.trade.create({ data: { source: "manual", ...data } as Prisma.TradeCreateInput });
  revalidatePath("/trades");
  redirect(`/trades/${saved.id}?saved=1`);
}

export async function deleteTradeAction(fd: FormData) {
  const id = str(fd, "id");
  if (!id) return;
  const t = await prisma.trade.findUnique({ where: { id } });
  if (t?.screenshot) await unlink(path.join(SHOTS, t.screenshot)).catch(() => {});
  // Deleting a csv trade removes its journal; re-importing the file brings the raw trade back.
  await prisma.trade.deleteMany({ where: { id } });
  revalidatePath("/trades");
  redirect("/trades");
}

export async function saveGoalAction(fd: FormData) {
  const min = num(fd, "weeklyGoalMin");
  const max = num(fd, "weeklyGoalMax");
  if (min == null || max == null || min < 0 || max < min) redirect("/dashboard?goalError=1");
  await prisma.setting.upsert({
    where: { id: 1 }, update: { weeklyGoalMin: min!, weeklyGoalMax: max! }, create: { id: 1, weeklyGoalMin: min!, weeklyGoalMax: max! },
  });
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function saveSettingsAction(fd: FormData) {
  const get = (k: string) => num(fd, k);
  const v = {
    accountSize: get("accountSize"), maxRiskPerTrade: get("maxRiskPerTrade"), maxDailyLoss: get("maxDailyLoss"),
    maxTradesPerDay: get("maxTradesPerDay"), weeklyGoalMin: get("weeklyGoalMin"), weeklyGoalMax: get("weeklyGoalMax"),
  };
  const bad = Object.values(v).some((x) => x == null || x < 0) || v.weeklyGoalMax! < v.weeklyGoalMin! || !Number.isInteger(v.maxTradesPerDay);
  if (bad) redirect("/settings?error=Every%20field%20needs%20a%20number%20%E2%89%A5%200%20(trades%20per%20day%20a%20whole%20number%2C%20goal%20max%20%E2%89%A5%20min).");
  const data = v as Record<keyof typeof v, number>;
  await prisma.setting.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

export async function saveReviewAction(fd: FormData) {
  const date = str(fd, "date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect("/review");
  const lesson = (str(fd, "lesson") ?? "").slice(0, 2000);
  await prisma.dailyReview.upsert({ where: { date: date! }, update: { lesson }, create: { date: date!, lesson } });
  revalidatePath("/review");
  revalidatePath("/weekly");
  redirect(`/review?date=${date}&saved=1`);
}
