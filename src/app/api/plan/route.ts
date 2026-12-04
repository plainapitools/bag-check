import { NextResponse } from "next/server";
import { flow, mintDecimals, pools, prices, slicePlan } from "@/lib/data";
import { buyPerHour } from "@/lib/money";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mint = q.get("mint") ?? "", raw = q.get("raw") ?? "";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) || !/^\d{1,30}$/.test(raw))
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  try {
    const [px, pl, decimals] = await Promise.all([prices([mint]), pools(mint), mintDecimals(mint)]);
    const chartUsd = (Number(raw) / 10 ** decimals) * (px[mint] ?? 0);
    const fl = pl[0] ? await flow(pl[0].address, mint).catch(() => null) : null;
    const volume24h = pl.reduce((s, p) => s + p.volume24h, 0);
    const plan = await slicePlan(mint, raw, chartUsd);
    return NextResponse.json({ chartUsd, volume24h, pace: buyPerHour(fl, volume24h), ...plan });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not build an exit plan right now." }, { status: 502 });
  }
}
