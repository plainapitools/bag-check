"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import styles from "../../page.module.css";

type Rung = { sizeUsd: number; outUsd: number | null; costPct: number | null };
type Pool = { address: string; name: string; dex: string; liquidityUsd: number; volume24h: number };
type Plan = { chartUsd: number; volume24h: number; oneShotUsd: number | null; options: { n: number; sliceUsd: number; totalUsd: number; gainUsd: number }[] };
type Data = {
  mint: string; price: number; rungs: Rung[]; pools: Pool[];
  flow: { sells: number; buys: number; sellUsd: number; buyUsd: number; biggestSellUsd: number } | null;
  capacity: { p1: number | null; p5: number | null; p10: number | null };
  info: { name: string; symbol: string; image?: string; holdersCount?: number; top10Pct?: number; mintAuthority: boolean; freezeAuthority: boolean };
};

const usd = (n: number) => (n >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(n < 10 ? 2 : 0)}`);
const cap = (n: number | null, rungs: Rung[]) => (n == null ? `Under ${usd(rungs[0]?.sizeUsd ?? 25)}` : usd(n));

export default function TokenPage({ params, searchParams }: { params: Promise<{ mint: string }>; searchParams: Promise<{ raw?: string; d?: string }> }) {
  const { mint } = use(params);
  const { raw, d: dec } = use(searchParams);
  const [d, setD] = useState<Data | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!raw || !dec) return;
    fetch(`/api/plan?mint=${mint}&raw=${raw}&decimals=${dec}`).then((r) => (r.ok ? r.json() : null)).then(setPlan).catch(() => {});
  }, [mint, raw, dec]);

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

      {raw && <ExitPlan plan={plan} symbol={d.info.symbol} mint={mint} />}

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

      {d.flow && (
        <>
          <h2 className={styles.h2}>What real traders just did (latest trades over $100, main pool)</h2>
          <ul className={styles.facts}>
            <li><b>{d.flow.sells}</b> sells over $100 ({usd(d.flow.sellUsd)}) vs <b>{d.flow.buys}</b> buys ({usd(d.flow.buyUsd)}): {d.flow.sellUsd > d.flow.buyUsd ? <b className={styles.loss}>more selling than buying</b> : "buyers outweigh sellers"}.</li>
            <li>Biggest single sell: <b>{usd(d.flow.biggestSellUsd)}</b>.{plan && plan.chartUsd > d.flow.biggestSellUsd && d.flow.biggestSellUsd > 0 ? <> Your bag ({usd(plan.chartUsd)}) is <b className={styles.loss}>{Math.round(plan.chartUsd / d.flow.biggestSellUsd)}x bigger</b> than any recent sell here.</> : ""}</li>
          </ul>
        </>
      )}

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

function ExitPlan({ plan, symbol, mint }: { plan: Plan | null; symbol: string; mint: string }) {
  if (!plan) return <><h2 className={styles.h2}>Your exit plan</h2><p className={styles.note}>Quoting your bag in slices...</p></>;
  if (plan.oneShotUsd == null) return <><h2 className={styles.h2}>Your exit plan</h2><p className={styles.verdict}>No route can buy your {symbol} right now, in one piece or in slices.</p></>;
  const best = plan.options.reduce<Plan["options"][number] | null>((b, o) => (o.gainUsd > (b?.gainUsd ?? 0) ? o : b), null);
  // Only new buyers lift the price back after a slice. Roughly half of 24h volume is buying.
  const buyPerMin = plan.volume24h / 2 / 1440;
  const minutes = best && buyPerMin > 0 ? Math.ceil(best.sliceUsd / buyPerMin) : null;
  return (
    <>
      <h2 className={styles.h2}>Your exit plan</h2>
      <p className={styles.verdict}>
        {best && best.gainUsd >= 1
          ? <>Sell in <b>{best.n} slices</b> instead of one go and get up to <b className={styles.real}>{usd(best.gainUsd)} more</b> ({usd(best.totalUsd)} vs {usd(plan.oneShotUsd)}).</>
          : <>Slicing barely helps here: one sell gets {usd(plan.oneShotUsd)}. Liquidity is deep enough for your size.</>}
      </p>
      {best && best.gainUsd >= 1 && minutes != null && (
        <p className={styles.note}>
          This is the best case: it assumes the price fully recovers between slices. Only new buyers make that happen. At {usd(plan.volume24h)} 24h volume (CoinGecko), buyers bring in roughly {usd(plan.volume24h / 2)} a day, so one {usd(best.sliceUsd)} slice needs at least {minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} min`} of buying to be absorbed. If sellers outnumber buyers, expect less.
        </p>
      )}
      {best && best.gainUsd >= 1 && (
        <p>
          <a className={styles.share} target="_blank" rel="noreferrer"
            href={`https://dial.to/?action=${encodeURIComponent(`solana-action:${location.origin}/api/actions/sell?mint=${mint}`)}`}>
            Sell the first slice (Solana Blink)
          </a>
          <span className={styles.note}> Opens a Blink: your wallet signs a Jupiter swap of one slice into USDC. Bag Check never holds your keys.</span>
        </p>
      )}
      <table className={styles.table}>
        <thead><tr><th>Slices</th><th>Each slice</th><th>Total you get</th><th>vs one sell</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>{usd(plan.chartUsd)}</td><td>{usd(plan.oneShotUsd)}</td><td></td></tr>
          {plan.options.map((o) => (
            <tr key={o.n}><td>{o.n}</td><td>{usd(o.sliceUsd)}</td><td>{usd(o.totalUsd)}</td><td className={o.gainUsd > 0 ? styles.real : ""}>{o.gainUsd >= 0 ? "+" : "-"}{usd(Math.abs(o.gainUsd))}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
