// Pure money math shared by the UI and its checks (no network).

export type Quote = { usdOut: number; priceImpactPct: number; hops: number } | { error: string };

/** Exit cost as text: a cost is "-x%", a gain is "+x%". */
export const pct = (cost: number) => {
  const r = Math.round(cost * 10) / 10; // sign follows the rounded value: no "-0.0%"
  return `${r > 0 ? "-" : r < 0 ? "+" : ""}${Math.abs(r).toFixed(1)}%`;
};

/**
 * Wallet totals. A token with no sell route is worth $0 on exit, not its chart value.
 * Tokens not quoted yet count at chart value until their quote arrives.
 */
export function totals(rows: { mint: string; chartUsd: number }[], quotes: Record<string, Quote>) {
  const chart = rows.reduce((s, r) => s + r.chartUsd, 0);
  const quoted = rows.filter((r) => quotes[r.mint]);
  const real = quoted.reduce((s, r) => { const q = quotes[r.mint]; return s + ("usdOut" in q ? q.usdOut : 0); }, 0);
  const chartQuoted = quoted.reduce((s, r) => s + r.chartUsd, 0);
  return {
    chart,
    quotedCount: quoted.length,
    exitUsd: real + (chart - chartQuoted),
    lossPct: chartQuoted > 0 ? ((chartQuoted - real) / chartQuoted) * 100 : 0,
    allDone: quoted.length === rows.length,
  };
}

export const usd = (n: number) => (Math.abs(n) >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(Math.abs(n) < 10 ? 2 : 0)}`);

/** What a sell costs vs chart value, as "-58.0%, $32,500 below chart" (or a gain). */
export function costText(chartUsd: number, outUsd: number) {
  const lost = chartUsd - outUsd;
  const p = chartUsd > 0 ? pct((lost / chartUsd) * 100) : "0.0%";
  return lost >= 0.5 ? `${p}, ${usd(lost)} below chart` : lost <= -0.5 ? `${p}, ${usd(-lost)} above chart` : p;
}

export type SliceOption = { n: number; sliceUsd: number; totalUsd: number; gainUsd: number };
export type Flow = { sells: number; buys: number; sellUsd: number; buyUsd: number; biggestSellUsd: number; hours: number };

/** Longest exit plan we will suggest: one week of buying. */
export const MAX_PLAN_HOURS = 24 * 7;

/** Buy USD per hour: real trades over $100 in the main pool (CoinGecko) when there are 10+, else half of 24h volume. */
export function buyPerHour(flow: Flow | null, volume24h: number): { perHour: number; from: "trades" | "volume" } {
  if (flow && flow.hours > 0 && flow.buys + flow.sells >= 10) return { perHour: flow.buyUsd / flow.hours, from: "trades" };
  return { perHour: volume24h / 2 / 24, from: "volume" };
}

/**
 * Hours of buying an n-slice plan needs: before each next slice, buyers must put back
 * the USDC the last slice took out (one slice's proceeds), so (n - 1) gaps.
 */
export const planHours = (o: SliceOption, perHour: number) =>
  perHour > 0 ? ((o.n - 1) * (o.totalUsd / o.n)) / perHour : Infinity;

/** Best plan (most extra USD, at least $1) among those that finish within maxHours, with its hours. */
export function bestPlan(options: SliceOption[], perHour: number, maxHours = MAX_PLAN_HOURS) {
  let best: (SliceOption & { hours: number }) | null = null;
  for (const o of options) {
    const hours = planHours(o, perHour);
    if (hours <= maxHours && o.gainUsd >= 1 && o.gainUsd > (best?.gainUsd ?? 0)) best = { ...o, hours };
  }
  return best;
}

export const duration = (h: number) =>
  !Number.isFinite(h) ? "forever (no buyers)" : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} hours` : h < 24 * 60 ? `${Math.round(h / 24)} days` : h < 24 * 730 ? `${Math.round(h / 24 / 30)} months` : `${Math.round(h / 24 / 365)} years`;

/** Fewest slices that still gain $1+, with its hours: the fairest "how long would it take" line. */
export function fastestPlan(options: SliceOption[], perHour: number) {
  const o = [...options].sort((a, b) => a.n - b.n).find((x) => x.gainUsd >= 1);
  return o ? { ...o, hours: planHours(o, perHour) } : null;
}

/** Native SOL a sell may use: keep 0.01 SOL for fees and the temporary wrapped-SOL account. */
export const SOL_FEE_RESERVE = BigInt(10_000_000);
export const solSellable = (lamports: bigint) => (lamports > SOL_FEE_RESERVE ? lamports - SOL_FEE_RESERVE : BigInt(0));

/**
 * 1/n of all the wallet's SOL (native minus reserve, plus wrapped). One swap pays from one side:
 * native (Jupiter wraps it on the fly) if it covers the slice, else wrapped SOL; null if neither does.
 */
export function solSlice(native: bigint, wrapped: bigint, n: number): { slice: bigint; fromNative: boolean } | null {
  const free = solSellable(native);
  const slice = (free + wrapped) / BigInt(n);
  if (slice <= free) return { slice, fromNative: true };
  if (slice <= wrapped) return { slice, fromNative: false };
  return null;
}
