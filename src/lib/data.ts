/* eslint-disable @typescript-eslint/no-explicit-any -- untyped third-party JSON */
// Server-only data access: Solana RPC, CoinGecko on-chain API, Jupiter quotes.
// Keys come from env and never reach the browser.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Flow, SliceOption } from "./money";

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SOL = "So11111111111111111111111111111111111111112";
const TOKEN_PROGRAMS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
];

const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

// CoinGecko: Pro key > Demo key > keyless GeckoTerminal (same on-chain paths, dev only).
function cgBase(): { base: string; headers: Record<string, string> } {
  if (process.env.COINGECKO_PRO_KEY)
    return { base: "https://pro-api.coingecko.com/api/v3/onchain", headers: { "x-cg-pro-api-key": process.env.COINGECKO_PRO_KEY } };
  if (process.env.COINGECKO_DEMO_KEY)
    return { base: "https://api.coingecko.com/api/v3/onchain", headers: { "x-cg-demo-api-key": process.env.COINGECKO_DEMO_KEY } };
  return { base: "https://api.geckoterminal.com/api/v2", headers: {} };
}

// ponytail: in-memory TTL cache, per server instance; good enough for a demo, use KV if traffic grows.
const cache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as T;
  const v = await fn();
  cache.set(key, { at: Date.now(), v });
  return v;
}

async function getJson(url: string, init?: RequestInit, tries = 3): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (r.status === 429 && i < tries - 1) { await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))); continue; }
    if (r.status === 400) return r.json().catch(() => ({ error: "400" })); // Jupiter: no route / not tradable
    if (!r.ok) throw new Error(`${r.status} ${url.split("?")[0]}`);
    return r.json();
  }
}

async function rpc(method: string, params: unknown[]): Promise<any> {
  const d = await getJson(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (d.error) throw new Error(`rpc ${method}: ${d.error.message}`);
  return d.result;
}

export type Holding = { mint: string; raw: string; amount: number; decimals: number };

/** All fungible balances of a wallet, merged per mint, SOL included (as wrapped-SOL mint). */
export async function holdings(owner: string): Promise<Holding[]> {
  return cached(`h:${owner}`, 30_000, async () => {
    const byMint = new Map<string, Holding>();
    for (const programId of TOKEN_PROGRAMS) {
      const res = await rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
      for (const acc of res.value) {
        const info = acc.account.data.parsed.info;
        const t = info.tokenAmount;
        if (!t || t.amount === "0" || t.decimals === 0) continue; // skip empties and NFTs
        const prev = byMint.get(info.mint);
        const raw = (BigInt(prev?.raw ?? "0") + BigInt(t.amount)).toString();
        byMint.set(info.mint, { mint: info.mint, raw, decimals: t.decimals, amount: Number(raw) / 10 ** t.decimals });
      }
    }
    const lamports: number = (await rpc("getBalance", [owner])).value;
    if (lamports > 0) {
      const prev = byMint.get(SOL);
      const raw = (BigInt(prev?.raw ?? "0") + BigInt(lamports)).toString();
      byMint.set(SOL, { mint: SOL, raw, decimals: 9, amount: Number(raw) / 1e9 });
    }
    return [...byMint.values()];
  });
}

/** USD prices for up to 30 mints per call (CoinGecko on-chain simple price). */
export async function prices(mints: string[]): Promise<Record<string, number>> {
  const { base, headers } = cgBase();
  const out: Record<string, number> = {};
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const d = await cached(`p:${chunk.join(",")}`, 60_000, () =>
      getJson(`${base}/simple/networks/solana/token_price/${chunk.join(",")}`, { headers }));
    const p = d.data?.attributes?.token_prices ?? {};
    for (const [k, v] of Object.entries(p)) if (v != null) out[k] = Number(v);
  }
  return out;
}

export type TokenInfo = {
  name: string; symbol: string; image?: string;
  holdersCount?: number; top10Pct?: number;
  mintAuthority: boolean; freezeAuthority: boolean; gtScore?: number;
};

export async function tokenInfo(mint: string): Promise<TokenInfo> {
  const { base, headers } = cgBase();
  return cached(`i:${mint}`, 600_000, async () => {
    const a = (await getJson(`${base}/networks/solana/tokens/${mint}/info`, { headers })).data.attributes;
    return {
      name: a.name, symbol: a.symbol, image: a.image_url && a.image_url !== "missing.png" ? a.image_url : undefined,
      holdersCount: a.holders?.count ?? undefined,
      top10Pct: a.holders?.distribution_percentage?.top_10 != null ? Number(a.holders.distribution_percentage.top_10) : undefined,
      mintAuthority: a.mint_authority === "yes", freezeAuthority: a.freeze_authority === "yes",
      gtScore: a.gt_score ?? undefined,
    };
  });
}

export type ExitQuote = { usdOut: number; priceImpactPct: number; hops: number } | { error: string };

/** What selling `raw` units of `mint` for USDC returns right now, per Jupiter's router. */
export async function exitQuote(mint: string, raw: string): Promise<ExitQuote> {
  if (mint === USDC) return { usdOut: Number(raw) / 1e6, priceImpactPct: 0, hops: 0 };
  const headers: Record<string, string> = process.env.JUPITER_API_KEY ? { "x-api-key": process.env.JUPITER_API_KEY } : {};
  const url = `https://api.jup.ag/swap/v1/quote?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=5000&restrictIntermediateTokens=true`;
  // Jupiter's router flips between routes on thin tokens (SPDR: ~$24K vs ~$32K for the same sell), so ask 3 times and keep the
  // lowest: an exit value must not be luckier than the typical route. Cached 2 min so the wallet table and exit plan agree.
  const one = async (): Promise<ExitQuote> => {
    try {
      const d = await getJson(url, { headers });
      if (d.error) return { error: d.errorCode || d.error };
      return { usdOut: Number(d.outAmount) / 1e6, priceImpactPct: Number(d.priceImpactPct) * 100, hops: d.routePlan?.length ?? 0 };
    } catch (e) {
      return { error: String((e as Error).message) };
    }
  };
  return cached(`q:${mint}:${raw}`, 120_000, async () => {
    const qs = await Promise.all([one(), one(), one()]);
    const ok = qs.filter((q): q is Exclude<ExitQuote, { error: string }> => "usdOut" in q);
    return ok.length ? ok.reduce((m, q) => (q.usdOut < m.usdOut ? q : m)) : qs[0];
  });
}

export type Pool = { address: string; name: string; dex: string; liquidityUsd: number; volume24h: number; createdAt?: string };

/** Top DEX pools of a token by liquidity (CoinGecko on-chain). */
export async function pools(mint: string): Promise<Pool[]> {
  const { base, headers } = cgBase();
  return cached(`pl:${mint}`, 120_000, async () => {
    const d = await getJson(`${base}/networks/solana/tokens/${mint}/pools?page=1`, { headers });
    return (d.data ?? []).filter((p: any) => Number(p.attributes.reserve_in_usd ?? 0) >= 1000).slice(0, 8).map((p: any) => ({
      address: p.attributes.address, name: p.attributes.name,
      dex: p.relationships?.dex?.data?.id ?? "?",
      liquidityUsd: Number(p.attributes.reserve_in_usd ?? 0),
      volume24h: Number(p.attributes.volume_usd?.h24 ?? 0),
      createdAt: p.attributes.pool_created_at ?? undefined,
    }));
  });
}

export type Rung = { sizeUsd: number; outUsd: number | null; costPct: number | null };

/** Sell-size ladder: what each USD-sized sell returns, via Jupiter. */
export async function ladder(mint: string, decimals: number, priceUsd: number, sizes = [25, 100, 1000, 5000, 25000, 100000]): Promise<Rung[]> {
  const out: Rung[] = [];
  for (const sizeUsd of sizes) {
    const raw = BigInt(Math.floor((sizeUsd / priceUsd) * 10 ** decimals)).toString();
    const q = await exitQuote(mint, raw);
    if ("error" in q) { out.push({ sizeUsd, outUsd: null, costPct: null }); break; }
    out.push({ sizeUsd, outUsd: q.usdOut, costPct: ((sizeUsd - q.usdOut) / sizeUsd) * 100 });
    if ((sizeUsd - q.usdOut) / sizeUsd > 0.5) break; // past 50% loss, bigger sizes add nothing
  }
  return out;
}

/** Largest sell size (USD) whose exit cost stays at or under `maxPct`, interpolated between rungs. */
export function capacity(rungs: Rung[], maxPct: number): number | null {
  let prev: Rung | null = null;
  for (const r of rungs) {
    if (r.costPct == null) return prev ? prev.sizeUsd : null;
    if (r.costPct > maxPct) {
      if (!prev || prev.costPct == null) return null;
      const t = (maxPct - prev.costPct) / (r.costPct - prev.costPct);
      return prev.sizeUsd + t * (r.sizeUsd - prev.sizeUsd);
    }
    prev = r;
  }
  return prev ? prev.sizeUsd : null; // never crossed: at least the biggest size tested
}

/** Selling `raw` in n equal slices (price recovering between them) vs. one market sell. */
export async function slicePlan(mint: string, raw: string, chartUsd: number): Promise<{ oneShotUsd: number | null; options: SliceOption[] }> {
  const one = await exitQuote(mint, raw);
  const oneShotUsd = "error" in one ? null : one.usdOut;
  const options: SliceOption[] = [];
  for (const n of [2, 4, 8, 16]) {
    const q = await exitQuote(mint, (BigInt(raw) / BigInt(n)).toString());
    if ("error" in q) continue;
    const totalUsd = q.usdOut * n;
    options.push({ n, sliceUsd: chartUsd / n, totalUsd, gainUsd: totalUsd - (oneShotUsd ?? 0) });
  }
  return { oneShotUsd, options };
}

/** Latest trades over $100 (last 24h, at most 300 per the API) in a pool (CoinGecko on-chain): real sell sizes, buy/sell pressure, and the hours they span. */
export async function flow(pool: string, mint: string): Promise<Flow> {
  const { base, headers } = cgBase();
  return cached(`f:${pool}`, 120_000, async () => {
    const d = await getJson(`${base}/networks/solana/pools/${pool}/trades?trade_volume_in_usd_greater_than=100`, { headers });
    const trades = d.data ?? [];
    // Under the 300 cap the list is the whole last 24h; at the cap it covers only back to its oldest trade.
    const oldest = Math.min(...trades.map((t: any) => Date.parse(t.attributes.block_timestamp)).filter(Number.isFinite));
    const hours = trades.length >= 300 && Number.isFinite(oldest) ? Math.max(1, (Date.now() - oldest) / 3.6e6) : 24;
    const f: Flow = { sells: 0, buys: 0, sellUsd: 0, buyUsd: 0, biggestSellUsd: 0, hours };
    for (const t of trades) {
      const a = t.attributes;
      if (a.is_anomalous) continue;
      const usd = Number(a.volume_in_usd);
      if (a.from_token_address === mint) { f.sells++; f.sellUsd += usd; f.biggestSellUsd = Math.max(f.biggestSellUsd, usd); }
      else { f.buys++; f.buyUsd += usd; }
    }
    return f;
  });
}

/**
 * Raw balance of one token in a wallet (all token accounts summed).
 * For SOL that is wrapped SOL; `native` adds the wallet's plain lamports.
 */
export async function tokenBalance(owner: string, mint: string): Promise<{ raw: bigint; decimals: number; native: bigint }> {
  const [res, lamports] = await Promise.all([
    rpc("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed" }]),
    mint === SOL ? rpc("getBalance", [owner]).then((b) => BigInt(b.value)) : BigInt(0),
  ]);
  let raw = BigInt(0), decimals = mint === SOL ? 9 : 0;
  for (const acc of res.value) {
    const t = acc.account.data.parsed.info.tokenAmount;
    raw += BigInt(t.amount); decimals = t.decimals;
  }
  return { raw, decimals, native: lamports };
}

/**
 * Unsigned Jupiter swap transaction (base64) selling `raw` of `mint` into USDC for `owner`.
 * wrapSol=true pays SOL from native lamports; false spends the wallet's wrapped-SOL account.
 */
export async function sellTx(mint: string, raw: string, owner: string, wrapSol = true): Promise<{ tx: string; usdOut: number }> {
  const headers: Record<string, string> = { "content-type": "application/json", ...(process.env.JUPITER_API_KEY ? { "x-api-key": process.env.JUPITER_API_KEY } : {}) };
  const quote = await getJson(`https://api.jup.ag/swap/v1/quote?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=300&restrictIntermediateTokens=true`, { headers });
  if (quote.error) throw new Error("No sell route for this token right now.");
  const swap = await getJson("https://api.jup.ag/swap/v1/swap", {
    method: "POST", headers,
    body: JSON.stringify({ quoteResponse: quote, userPublicKey: owner, wrapAndUnwrapSol: wrapSol, dynamicComputeUnitLimit: true, prioritizationFeeLamports: "auto" }),
  });
  if (!swap.swapTransaction) throw new Error("Could not build the sell transaction.");
  return { tx: swap.swapTransaction, usdOut: Number(quote.outAmount) / 1e6 };
}

/** A mint's decimals, read on-chain. */
export async function mintDecimals(mint: string): Promise<number> {
  return cached(`d:${mint}`, 3_600_000, async () => {
    const d = (await rpc("getAccountInfo", [mint, { encoding: "jsonParsed" }]))?.value?.data?.parsed?.info?.decimals;
    if (!Number.isInteger(d)) throw new Error(`no decimals for ${mint}`);
    return d;
  });
}

/** The wallet's priced holdings worth $1+, biggest first: `top` is what the wallet view shows. */
export async function bagRows(wallet: string, maxRows = 15) {
  const hs = await holdings(wallet);
  const px = await prices(hs.map((h) => h.mint));
  const priced = hs
    .filter((h) => px[h.mint] != null)
    .map((h) => ({ ...h, price: px[h.mint], chartUsd: h.amount * px[h.mint] }))
    .filter((h) => h.chartUsd >= 1)
    .sort((a, b) => b.chartUsd - a.chartUsd);
  return { hs, priced, top: priced.slice(0, maxRows) };
}

// Server signatures, so share cards only show numbers this server computed.
const SECRET = process.env.SHARE_SECRET || process.env.COINGECKO_PRO_KEY || process.env.COINGECKO_DEMO_KEY || process.env.JUPITER_API_KEY || "dev-only";
export const sign = (s: string) => createHmac("sha256", SECRET).update(s).digest("base64url").slice(0, 22);
export const signed = (s: string, sig: string | null | undefined) => {
  const a = Buffer.from(sign(s)), b = Buffer.from(sig ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
};
