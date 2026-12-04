import { NextResponse } from "next/server";
import { exitQuote } from "@/lib/data";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mint = q.get("mint") ?? "", raw = q.get("raw") ?? "";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) || !/^\d{1,30}$/.test(raw))
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  return NextResponse.json(await exitQuote(mint, raw));
}
