"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import styles from "../../page.module.css";

type Rung = { sizeUsd: number; outUsd: number | null; costPct: number | null };
type Pool = { address: string; name: string; dex: string; liquidityUsd: number; volume24h: number };
type Data = {
  mint: string; price: number; rungs: Rung[]; pools: Pool[];
  capacity: { p1: number | null; p5: number | null; p10: number | null };
  info: { name: string; symbol: string; image?: string; holdersCount?: number; top10Pct?: number; mintAuthority: boolean; freezeAuthority: boolean };
};

const usd = (n: number) => (n >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(n < 10 ? 2 : 0)}`);
const cap = (n: number | null, rungs: Rung[]) => (n == null ? `Under ${usd(rungs[0]?.sizeUsd ?? 25)}` : usd(n));

export default function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = use(params);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/token?mint=${mint}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) setErr(j.error);
        else setD(j);
      })
      .catch(() => setErr("Something broke"));
  }, [mint]);

  if (err) return <main className={styles.main}><p className={styles.err}>{err}</p></main>;
  if (!d) return <main className={styles.main}><p className={styles.note}>Asking Jupiter what each sell size really returns...</p></main>;

  const verdict = d.capacity.p5 == null
    ? `Even a ${usd(d.rungs[0]?.sizeUsd ?? 25)} sell loses over 5% here. Treat this token as illiquid.`
    : `You can sell up to about ${usd(d.capacity.p5)} of ${d.info.symbol} before exit costs pass 5%.`;

  return (
    <main className={styles.main}>
      <p><Link href="/" className={styles.note}>← Bag Check</Link></p>
      <header className={styles.head}>
        <h1>{d.info.symbol} exit check</h1>
        <p>{d.info.name} · price {d.price < 0.01 ? `$${d.price.toPrecision(3)}` : usd(d.price)}</p>
      </header>
      <p className={styles.verdict}>{verdict}</p>

      <section className={styles.totals}>
        <div><span>Max sell at ≤1% cost</span><b>{cap(d.capacity.p1, d.rungs)}</b></div>
        <div><span>Max sell at ≤5% cost</span><b className={styles.real}>{cap(d.capacity.p5, d.rungs)}</b></div>
        <div><span>Max sell at ≤10% cost</span><b>{cap(d.capacity.p10, d.rungs)}</b></div>
      </section>

      <h2 className={styles.h2}>What each sell returns</h2>
      <p className={styles.note}>Exit cost = chart value minus what Jupiter&apos;s best route pays in USDC, so it includes DEX fees and price impact.</p>
      <table className={styles.table}>
        <thead><tr><th>You sell</th><th>You get (USDC)</th><th>Exit cost</th></tr></thead>
        <tbody>
          {d.rungs.map((r) => (
            <tr key={r.sizeUsd}>
              <td>{usd(r.sizeUsd)}</td>
              <td>{r.outUsd == null ? <span className={styles.dead}>No route</span> : usd(r.outUsd)}</td>
              <td className={r.costPct != null && r.costPct > 5 ? styles.loss : ""}>{r.costPct == null ? "" : `-${r.costPct.toFixed(1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className={styles.h2}>Who could exit before you</h2>
      <ul className={styles.facts}>
        {d.info.top10Pct != null && (
          <li>Top 10 wallets hold <b>{Math.round(d.info.top10Pct)}%</b>{d.info.holdersCount ? ` (of ${d.info.holdersCount.toLocaleString("en-US")} holders)` : ""}.</li>
        )}
        <li>Mint authority: <b className={d.info.mintAuthority ? styles.loss : ""}>{d.info.mintAuthority ? "active, supply can grow" : "renounced"}</b></li>
        <li>Freeze authority: <b className={d.info.freezeAuthority ? styles.loss : ""}>{d.info.freezeAuthority ? "active, your tokens can be frozen" : "renounced"}</b></li>
      </ul>

      <h2 className={styles.h2}>Where the liquidity sits</h2>
      <table className={styles.table}>
        <thead><tr><th>Pool</th><th>DEX</th><th>Liquidity</th><th>24h volume</th></tr></thead>
        <tbody>
          {d.pools.map((p) => (
            <tr key={p.address}><td>{p.name}</td><td>{p.dex}</td><td>{usd(p.liquidityUsd)}</td><td>{usd(p.volume24h)}</td></tr>
          ))}
        </tbody>
      </table>

      <footer className={styles.foot}>Data by <a href="https://www.coingecko.com/en/api">CoinGecko API</a> · Sell quotes by Jupiter · Read-only.</footer>
    </main>
  );
}
