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
