import { NextResponse } from "next/server";
import { exitQuote, mintDecimals, prices, sellTx, SOL, tokenBalance, tokenInfo } from "@/lib/data";
import { costText, solSlice, usd } from "@/lib/money";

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
const SLICES = [16, 8, 4, 2];

export const OPTIONS = () => new Response(null, { headers: HEADERS });

/** Chart value of `raw` units vs what Jupiter pays for them now. */
async function sliceCost(mint: string, raw: bigint, decimals: number) {
  const [px, q] = await Promise.all([prices([mint]), exitQuote(mint, raw.toString())]);
  if ("error" in q || !px[mint]) return null;
  return { outUsd: q.usdOut, chartUsd: (Number(raw) / 10 ** decimals) * px[mint] };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mint = url.searchParams.get("mint") ?? "";
  const bag = url.searchParams.get("raw") ?? "";
  if (!isAddr(mint)) return json({ message: "Missing or bad token mint" }, 400);
  const info = await tokenInfo(mint).catch(() => null);
  const sym = info?.symbol ?? "token";
  // With the checked bag's size in the link, every button shows its live price and cost before anyone clicks.
  const costs: (Awaited<ReturnType<typeof sliceCost>>)[] = [];
  if (/^\d{1,30}$/.test(bag)) {
    const decimals = await mintDecimals(mint).catch(() => null);
    // One at a time: stays inside Jupiter's rate limit (same quotes as the exit plan, often cached).
    if (decimals != null) for (const n of SLICES) costs.push(await sliceCost(mint, BigInt(bag) / BigInt(n), decimals).catch(() => null));
  }
  return json({
    type: "action",
    icon: info?.image ?? `${url.origin}/icon.svg`,
    title: `Exit ${sym} in slices`,
    description:
      `One big sell on a thin token costs you. This sells a slice of your ${sym} into USDC through Jupiter, and every slice still costs something vs chart value. ` +
      (costs.some(Boolean) ? "Each button shows the live USDC you get and the cost vs chart value for the bag you checked. " : "") +
      `Your wallet shows the exact amount before you sign. Data by CoinGecko API.`,
    label: "Sell a slice",
    links: {
      actions: SLICES.map((n, i) => {
        const c = costs[i];
        return {
          type: "transaction",
          label: c ? `Sell 1/${n}: ~${usd(c.outUsd)} (${costText(c.chartUsd, c.outUsd).split(",")[0]})` : `Sell 1/${n}`,
          href: `${url.origin}/api/actions/sell?mint=${mint}&n=${n}`,
        };
      }),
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
    const { raw, decimals, native } = await tokenBalance(account, mint);
    const sol = mint === SOL ? solSlice(native, raw, n) : null;
    if (mint === SOL && !sol) return json({ message: "Your SOL is split between plain and wrapped SOL. Pick a smaller slice." }, 400);
    const slice = sol ? sol.slice : raw / BigInt(n);
    if (slice === BigInt(0)) return json({ message: "Your wallet holds none of this token." }, 400);
    const [{ tx, usdOut }, px] = await Promise.all([sellTx(mint, slice.toString(), account, sol?.fromNative ?? true), prices([mint]).catch(() => ({} as Record<string, number>))]);
    const chartUsd = px[mint] ? (Number(slice) / 10 ** decimals) * px[mint] : null;
    const cost = chartUsd ? ` (${costText(chartUsd, usdOut)})` : "";
    return json({ type: "transaction", transaction: tx, message: `Selling 1/${n} of your bag for about ${usd(usdOut)} USDC${cost}.` });
  } catch (e) {
    return json({ message: (e as Error).message.startsWith("No sell route") || (e as Error).message.startsWith("Could not") ? (e as Error).message : "Could not build the sell right now." }, 502);
  }
}
