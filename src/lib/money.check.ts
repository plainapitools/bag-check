// Run: node src/lib/money.check.ts  (Node 24 strips types)
import assert from "node:assert";
import { bestPlan, buyPerHour, costText, duration, fastestPlan, planHours, pct, solSellable, solSlice, totals } from "./money.ts";

const rows = [{ mint: "A", chartUsd: 1000 }, { mint: "B", chartUsd: 100 }, { mint: "C", chartUsd: 10 }];
const q = (usdOut: number) => ({ usdOut, priceImpactPct: 0, hops: 1 });

// Nothing quoted yet: exit shown at chart value, no loss.
let t = totals(rows, {});
assert.deepEqual([t.chart, t.exitUsd, t.lossPct, t.allDone], [1110, 1110, 0, false]);

// A quoted at 800, B has no route (worth $0), C pending.
t = totals(rows, { A: q(800), B: { error: "NO_ROUTE" } });
assert.equal(t.exitUsd, 800 + 0 + 10);
assert.equal(t.lossPct, ((1100 - 800) / 1100) * 100);
assert.equal(t.allDone, false);

// All quoted.
t = totals(rows, { A: q(800), B: { error: "NO_ROUTE" }, C: q(9) });
assert.equal(t.exitUsd, 809);
assert.equal(t.allDone, true);

// Stablecoins can exit slightly above chart: a gain, not a loss.
t = totals([{ mint: "U", chartUsd: 100 }], { U: q(100.2) });
assert.ok(t.lossPct < 0);
assert.equal(pct(t.lossPct), "+0.2%");
assert.equal(pct(25), "-25.0%");
assert.equal(pct(0), "0.0%");
assert.equal(pct(-0.03), "0.0%");
assert.equal(pct(0.04), "0.0%");

// Empty wallet.
t = totals([], {});
assert.deepEqual([t.chart, t.exitUsd, t.lossPct, t.allDone], [0, 0, 0, true]);
// Exit plan: best gain only among plans that finish within a week of buying.
const opts = [
  { n: 4, sliceUsd: 250, totalUsd: 800, gainUsd: 100 },
  { n: 16, sliceUsd: 62.5, totalUsd: 960, gainUsd: 260 },
];
assert.equal(planHours(opts[0], 10), (3 * 200) / 10); // 3 gaps x $200 slice proceeds
assert.equal(bestPlan(opts, 10)?.n, 16); // 16 slices: 15 x $60 / $10 = 90h, fits
assert.equal(bestPlan(opts, 5)?.n, 4); // 16 slices now 180h > 168h; 4 slices 120h fits
assert.equal(bestPlan(opts, 1), null); // nothing fits: too thin
assert.equal(bestPlan(opts, 0), null); // no buyers at all
assert.equal(bestPlan(opts, 1, Infinity)?.n, 16); // uncapped: biggest gain
assert.equal(duration(Infinity), "forever (no buyers)");
assert.equal(duration(30), "30 hours");
assert.equal(duration(24 * 330), "11 months");
assert.deepEqual(buyPerHour({ sells: 4, buys: 6, sellUsd: 400, buyUsd: 480, biggestSellUsd: 100, hours: 24 }, 1e6), { perHour: 20, from: "trades" });
assert.deepEqual(buyPerHour({ sells: 0, buys: 1, sellUsd: 0, buyUsd: 100, biggestSellUsd: 0, hours: 24 }, 4800), { perHour: 100, from: "volume" }); // 1 trade is noise
assert.equal(fastestPlan(opts, 1)?.n, 4); // fewest slices with a gain
assert.equal(fastestPlan([{ n: 2, sliceUsd: 50, totalUsd: 100, gainUsd: 0 }], 1), null);
assert.deepEqual(buyPerHour(null, 4800), { perHour: 100, from: "volume" });
assert.equal(costText(56000, 23783), "-57.5%, $32,217 below chart");
assert.equal(costText(100, 100.2), "+0.2%");
assert.equal(solSellable(BigInt(5_000_000)), BigInt(0));
assert.equal(solSellable(BigInt(2_000_000_000)), BigInt(1_990_000_000));
assert.equal(duration(24 * 365 * 10), "10 years");
// SOL Blink: native 196.01 SOL + wrapped 134 SOL (the Stablecoin demo wallet, roughly).
const sol = (x: number) => BigInt(Math.round(x * 1e9));
assert.deepEqual(solSlice(sol(196.01), sol(134), 4), { slice: sol(82.5), fromNative: true }); // 1/4 of all 330 SOL
assert.deepEqual(solSlice(sol(0.01), sol(8), 2), { slice: sol(4), fromNative: false }); // only wrapped SOL
assert.equal(solSlice(sol(5.01), sol(5), 1), null); // neither side alone covers it
console.log("money ok");
