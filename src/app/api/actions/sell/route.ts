import { NextResponse } from "next/server";
import { sellTx, tokenBalance, tokenInfo } from "@/lib/data";

// Solana Action (Blink): "sell one slice of your bag into USDC". The user's wallet signs; we never hold keys.
// Spec: https://solana.com/docs/advanced/actions
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};
const isAddr = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEADERS });
const SLICES = [16, 8, 4];

export const OPTIONS = () => new Response(null, { headers: HEADERS });

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mint = url.searchParams.get("mint") ?? "";
  if (!isAddr(mint)) return json({ message: "Missing or bad token mint" }, 400);
  const info = await tokenInfo(mint).catch(() => null);
  const sym = info?.symbol ?? "this token";
  return json({
    type: "action",
    icon: info?.image ?? `${url.origin}/icon.svg`,
    title: `Exit ${sym} in slices`,
    description: `One big sell on a thin token costs you. Sell a slice of your ${sym} into USDC now and the rest later, after buyers refill the pool. Quote by Jupiter, data by CoinGecko API.`,
    label: "Sell a slice",
    links: {
      actions: SLICES.map((n) => ({ type: "transaction", label: `Sell 1/${n}`, href: `${url.origin}/api/actions/sell?mint=${mint}&n=${n}` })),
    },
  });
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const mint = url.searchParams.get("mint") ?? "";
  const n = Number(url.searchParams.get("n"));
  const { account } = await req.json().catch(() => ({ account: "" }));
  if (!isAddr(mint) || !SLICES.includes(n) || !isAddr(account ?? "")) return json({ message: "Bad request" }, 400);
  try {
    const { raw } = await tokenBalance(account, mint);
    const slice = raw / BigInt(n);
    if (slice === BigInt(0)) return json({ message: "Your wallet holds none of this token." }, 400);
    const { tx, usdOut } = await sellTx(mint, slice.toString(), account);
    return json({ type: "transaction", transaction: tx, message: `Selling 1/${n} of your bag for about $${usdOut.toFixed(2)} USDC.` });
  } catch (e) {
    return json({ message: (e as Error).message.startsWith("No sell route") || (e as Error).message.startsWith("Could not") ? (e as Error).message : "Could not build the sell right now." }, 502);
  }
}
