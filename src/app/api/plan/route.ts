import { NextResponse } from "next/server";
import { pools, prices, slicePlan } from "@/lib/data";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mint = q.get("mint") ?? "", raw = q.get("raw") ?? "", decimals = Number(q.get("decimals"));
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) || !/^\d{1,30}$/.test(raw) || !Number.isInteger(decimals))
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  try {
    const [px, pl] = await Promise.all([prices([mint]), pools(mint)]);
    const chartUsd = (Number(raw) / 10 ** decimals) * (px[mint] ?? 0);
    const plan = await slicePlan(mint, raw, chartUsd);
    const volume24h = pl.reduce((s, p) => s + p.volume24h, 0);
    return NextResponse.json({ chartUsd, volume24h, ...plan });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not build an exit plan right now." }, { status: 502 });
  }
}
