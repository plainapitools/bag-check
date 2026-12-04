import { NextResponse } from "next/server";
import { bagRows, tokenInfo, USDC } from "@/lib/data";

const isAddress = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet")?.trim() ?? "";
  if (!isAddress(wallet)) return NextResponse.json({ error: "Not a Solana address" }, { status: 400 });
  try {
    const { hs, priced, top } = await bagRows(wallet);
    const infos = await Promise.all(top.map((h) => tokenInfo(h.mint).catch(() => null)));
    return NextResponse.json({
      wallet,
      rows: top.map((h, i) => ({ ...h, info: infos[i], stable: h.mint === USDC })),
      hidden: { count: priced.length - top.length, chartUsd: priced.slice(top.length).reduce((s, h) => s + h.chartUsd, 0) },
      unpriced: hs.length - priced.length,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not read this wallet right now. Check the address and try again." }, { status: 502 });
  }
}
