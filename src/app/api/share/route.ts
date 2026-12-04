import { NextResponse } from "next/server";
import { bagRows, sign, signed } from "@/lib/data";
import { demoLabel } from "@/lib/demos";

type SignedQuote = { mint: string; raw: string; usdOut?: number; t?: number; sig?: string };
const MAX_AGE_MS = 3_600_000;

// Builds a share link whose numbers the server computed: chart value from live balances and prices,
// exit value only from quotes this server signed in /api/exit in the last hour, for every row the wallet view shows.
// The name on the card comes from the wallet (demo label), never from the request.
export async function POST(req: Request) {
  const { wallet, quotes } = (await req.json().catch(() => ({}))) as { wallet?: string; quotes?: SignedQuote[] };
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet ?? "") || !Array.isArray(quotes)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    const { top } = await bagRows(wallet!);
    let c = 0, r = 0;
    for (const row of top) {
      const q = quotes.find((x) => x.mint === row.mint);
      const fresh = q && typeof q.t === "number" && Date.now() - q.t < MAX_AGE_MS && signed(`${q.mint}:${q.raw}:${q.usdOut ?? 0}:${q.t}`, q.sig);
      // Active wallets drift a little between check and share (fees, RPC nodes a slot apart): allow 1%, scaled.
      const ratio = q && /^\d{1,30}$/.test(q.raw) && BigInt(q.raw) > BigInt(0) ? Number(row.raw) / Number(q.raw) : 0;
      if (!fresh || Math.abs(ratio - 1) > 0.01)
        return NextResponse.json({ error: "Balances changed or the check is over an hour old. Run the check again, then share." }, { status: 409 });
      c += row.chartUsd;
      r += (q!.usdOut ?? 0) * ratio;
    }
    const p = { w: wallet!, c: String(Math.round(c)), r: String(Math.round(r)), n: demoLabel(wallet!) };
    return NextResponse.json({ c: Number(p.c), r: Number(p.r), url: `/s?${new URLSearchParams({ ...p, s: sign(`${p.w}|${p.c}|${p.r}|${p.n}`) })}` });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not build the share link right now." }, { status: 502 });
  }
}
