import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Trading Journal", description: "Private trade journal" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-zinc-800">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 text-sm">
            <Link href="/dashboard" className="font-semibold text-emerald-400">Trading Journal</Link>
            <Link href="/dashboard" className="text-zinc-300 hover:text-white">Dashboard</Link>
            <Link href="/trades" className="text-zinc-300 hover:text-white">Trades</Link>
            <Link href="/trades/new" className="text-zinc-300 hover:text-white">Add trade</Link>
            <Link href="/import" className="text-zinc-300 hover:text-white">Import</Link>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
