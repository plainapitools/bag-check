// Run: node src/lib/money.check.ts  (Node 24 strips types)
import assert from "node:assert";
import { pct, totals } from "./money.ts";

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
console.log("money ok");
