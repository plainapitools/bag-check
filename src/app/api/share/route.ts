import { NextResponse } from "next/server";
import { bagRows, sign, signed } from "@/lib/data";

type SignedQuote = { mint: string; raw: string; usdOut?: number; sig?: string };

// Builds a share link whose numbers the server computed: chart value from live balances and prices,
// exit value only from quotes this server signed in /api/exit, for every row the wallet view shows.
export async function POST(req: Request) {
  const { wallet, name, quotes } = (await req.json().catch(() => ({}))) as { wallet?: string; name?: string; quotes?: SignedQuote[] };
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet ?? "") || !Array.isArray(quotes)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    const { top } = await bagRows(wallet!);
    let c = 0, r = 0;
    for (const row of top) {
      const q = quotes.find((x) => x.mint === row.mint && x.raw === row.raw);
      if (!q || !signed(`${q.mint}:${q.raw}:${q.usdOut ?? 0}`, q.sig))
        return NextResponse.json({ error: "Balances changed. Run the check again, then share." }, { status: 409 });
      c += row.chartUsd;
      r += q.usdOut ?? 0;
    }
    const p = { w: wallet!, c: String(Math.round(c)), r: String(Math.round(r)), n: name ?? "" };
    return NextResponse.json({ c: Number(p.c), r: Number(p.r), url: `/s?${new URLSearchParams({ ...p, s: sign(`${p.w}|${p.c}|${p.r}|${p.n}`) })}` });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not build the share link right now." }, { status: 502 });
  }
}
