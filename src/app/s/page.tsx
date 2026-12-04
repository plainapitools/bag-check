import type { Metadata } from "next";
import Go from "./go";

type SP = Promise<Record<string, string | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const p = await searchParams;
  const og = `/api/og?${new URLSearchParams({ c: p.c ?? "0", r: p.r ?? "0", n: p.n ?? "" })}`;
  const title = "Your wallet lies. Bag Check shows what you can actually sell it for.";
  return { title, openGraph: { title, images: [og] }, twitter: { card: "summary_large_image", title, images: [og] } };
}

export default async function Share({ searchParams }: { searchParams: SP }) {
  const p = await searchParams;
  return <Go wallet={p.w ?? ""} />;
}
