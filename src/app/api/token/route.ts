import { NextResponse } from "next/server";
import { capacity, flow, ladder, mintDecimals, pools, prices, tokenInfo } from "@/lib/data";

export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint") ?? "";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return NextResponse.json({ error: "bad mint" }, { status: 400 });
  try {
    const [info, px, pl, dec] = await Promise.all([tokenInfo(mint), prices([mint]), pools(mint), mintDecimals(mint)]);
    const price = px[mint];
    if (!price) return NextResponse.json({ error: "No price for this token" }, { status: 404 });
    const [rungs, fl] = await Promise.all([ladder(mint, dec, price), pl[0] ? flow(pl[0].address, mint).catch(() => null) : null]);
    return NextResponse.json({
      mint, info, price, pools: pl, rungs, flow: fl,
      capacity: { p1: capacity(rungs, 1), p5: capacity(rungs, 5), p10: capacity(rungs, 10) },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not load this token. It may be too new or not traded on a DEX." }, { status: 502 });
  }
}
