import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const ext = file.split(".").pop() ?? "";
  if (!/^[\w-]+\.\w+$/.test(file) || !TYPES[ext]) return new Response("Bad request", { status: 400 });
  try {
    const bytes = await readFile(path.join(process.cwd(), "data", "screenshots", file));
    return new Response(bytes, { headers: { "Content-Type": TYPES[ext], "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
