import type { Metadata } from "next";
import { signed } from "@/lib/data";
import Go from "./go";

type SP = Promise<Record<string, string | undefined>>;

// Share links carry numbers /api/share computed and signed; unsigned or edited links get the default card.
export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const p = await searchParams;
  const ok = signed(`${p.w}|${p.c}|${p.r}|${p.n ?? ""}`, p.s);
  const og = ok ? `/api/og?${new URLSearchParams({ w: p.w!, c: p.c!, r: p.r!, n: p.n ?? "", s: p.s! })}` : "/api/og";
  const title = "Your wallet lies. Bag Check shows what you can actually sell it for.";
  return { title, openGraph: { title, images: [og] }, twitter: { card: "summary_large_image", title, images: [og] } };
}

export default async function Share({ searchParams }: { searchParams: SP }) {
  const p = await searchParams;
  return <Go wallet={p.w ?? ""} />;
}
