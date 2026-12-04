// Run: node src/lib/capacity.check.ts  (Node 24 strips types)
import assert from "node:assert";
import { capacity } from "./data.ts";

const rungs = [
  { sizeUsd: 100, outUsd: 99.5, costPct: 0.5 },
  { sizeUsd: 1000, outUsd: 970, costPct: 3 },
  { sizeUsd: 5000, outUsd: 4000, costPct: 20 },
];
assert.equal(capacity(rungs, 1), 100 + (0.5 / 2.5) * 900); // between 100 and 1000
assert.equal(capacity(rungs, 10), 1000 + (7 / 17) * 4000);
assert.equal(capacity(rungs, 25), 5000); // never crossed: biggest size tested
assert.equal(capacity([{ sizeUsd: 100, outUsd: 50, costPct: 50 }], 5), null); // even smallest too costly
assert.equal(capacity([{ sizeUsd: 100, outUsd: 99, costPct: 1 }, { sizeUsd: 1000, outUsd: null, costPct: null }], 5), 100); // no route above
console.log("capacity ok");
