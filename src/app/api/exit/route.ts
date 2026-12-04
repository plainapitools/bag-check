import { NextResponse } from "next/server";
import { exitQuote, sign } from "@/lib/data";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mint = q.get("mint") ?? "", raw = q.get("raw") ?? "";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) || !/^\d{1,30}$/.test(raw))
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  const quote = await exitQuote(mint, raw);
  // Signed so /api/share can trust this quote later without asking Jupiter again.
  const t = Date.now();
  return NextResponse.json({ ...quote, t, sig: sign(`${mint}:${raw}:${"usdOut" in quote ? quote.usdOut : 0}:${t}`) });
}
