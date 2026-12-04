/* eslint-disable @typescript-eslint/no-explicit-any -- untyped third-party JSON */
// Server-only data access: Solana RPC, CoinGecko on-chain API, Jupiter quotes.
// Keys come from env and never reach the browser.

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
  return cached(`q:${mint}:${raw}`, 30_000, async () => {
    try {
      const d = await getJson(url, { headers });
      if (d.error) return { error: d.errorCode || d.error };
      return { usdOut: Number(d.outAmount) / 1e6, priceImpactPct: Number(d.priceImpactPct) * 100, hops: d.routePlan?.length ?? 0 };
    } catch (e) {
      return { error: String((e as Error).message) };
    }
  });
}
