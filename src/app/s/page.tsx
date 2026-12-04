import type { Metadata } from "next";
import { holdings, prices } from "@/lib/data";
import Go from "./go";

type SP = Promise<Record<string, string | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const p = await searchParams;
  const ok = await plausible(p.w ?? "", Number(p.c), Number(p.r));
  const og = ok ? `/api/og?${new URLSearchParams({ c: p.c!, r: p.r!, n: p.n ?? "" })}` : "/api/og?c=0&r=0";
  const title = "Your wallet lies. Bag Check shows what you can actually sell it for.";
  return { title, openGraph: { title, images: [og] }, twitter: { card: "summary_large_image", title, images: [og] } };
}

export default async function Share({ searchParams }: { searchParams: SP }) {
  const p = await searchParams;
  return <Go wallet={p.w ?? ""} />;
}

// Share numbers come from the link, so check them against the wallet before putting them on a card:
// chart value must match the wallet's real chart value within 15%, and exit value can't beat it by more than 2%.
async function plausible(wallet: string, c: number, r: number): Promise<boolean> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet) || !Number.isFinite(c) || !Number.isFinite(r) || c <= 0 || r < 0 || r > c * 1.02) return false;
  try {
    const hs = await holdings(wallet);
    const px = await prices(hs.map((h) => h.mint));
    const chart = hs.reduce((s, h) => s + (px[h.mint] ? h.amount * px[h.mint] : 0), 0);
    return Math.abs(chart - c) <= chart * 0.15;
  } catch {
    return false;
  }
}
