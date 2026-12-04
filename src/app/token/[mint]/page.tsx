"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import styles from "../../page.module.css";
import { bestPlan, costText, duration, fastestPlan, MAX_PLAN_HOURS, pct, planHours, usd, type SliceOption } from "@/lib/money";

type Rung = { sizeUsd: number; outUsd: number | null; costPct: number | null };
type Pool = { address: string; name: string; dex: string; liquidityUsd: number; volume24h: number };
type Plan = { chartUsd: number; volume24h: number; pace: { perHour: number; from: "trades" | "volume" }; oneShotUsd: number | null; options: SliceOption[] };
type Data = {
  mint: string; price: number; rungs: Rung[]; pools: Pool[];
  flow: { sells: number; buys: number; sellUsd: number; buyUsd: number; biggestSellUsd: number } | null;
  capacity: { p1: number | null; p5: number | null; p10: number | null };
  info: { name: string; symbol: string; image?: string; holdersCount?: number; top10Pct?: number; mintAuthority: boolean; freezeAuthority: boolean };
};

const cap = (n: number | null, rungs: Rung[]) => (n == null ? `Under ${usd(rungs[0]?.sizeUsd ?? 25)}` : usd(n));

export default function TokenPage({ params, searchParams }: { params: Promise<{ mint: string }>; searchParams: Promise<{ raw?: string }> }) {
  const { mint } = use(params);
  const { raw } = use(searchParams);
  const [d, setD] = useState<Data | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!raw) return;
    fetch(`/api/plan?mint=${mint}&raw=${raw}`).then((r) => (r.ok ? r.json() : null)).then(setPlan).catch(() => {});
  }, [mint, raw]);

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

      {raw && <ExitPlan plan={plan} symbol={d.info.symbol} mint={mint} raw={raw}
        sellersLead={!!d.flow && d.flow.sells + d.flow.buys >= 10 && d.flow.sellUsd > d.flow.buyUsd} />}

      <h2 className={styles.h2}>What each sell returns</h2>
      <p className={styles.note}>Exit cost = chart value minus what Jupiter&apos;s best route pays in USDC, so it includes DEX fees and price impact.</p>
      <table className={styles.table}>
        <thead><tr><th>You sell</th><th>You get (USDC)</th><th>Exit cost</th></tr></thead>
        <tbody>
          {d.rungs.map((r) => (
            <tr key={r.sizeUsd}>
              <td>{usd(r.sizeUsd)}</td>
              <td>{r.outUsd == null ? <span className={styles.dead}>No route</span> : usd(r.outUsd)}</td>
              <td className={r.costPct != null && r.costPct > 5 ? styles.loss : ""}>{r.costPct == null ? "" : pct(r.costPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {d.flow && (
        <>
          <h2 className={styles.h2}>What real traders just did (latest trades over $100, main pool)</h2>
          <ul className={styles.facts}>
            {d.flow.sells + d.flow.buys < 10
              ? <li>Only <b>{d.flow.sells + d.flow.buys}</b> {d.flow.sells + d.flow.buys === 1 ? "trade" : "trades"} over $100 lately ({d.flow.sells} sells, {d.flow.buys} buys): too few to tell if buyers or sellers lead.</li>
              : <li><b>{d.flow.sells}</b> sells over $100 ({usd(d.flow.sellUsd)}) vs <b>{d.flow.buys}</b> buys ({usd(d.flow.buyUsd)}): {d.flow.sellUsd > d.flow.buyUsd ? <b className={styles.loss}>more selling than buying</b> : "buyers outweigh sellers"}.</li>}
            {d.flow.sells > 0 && <li>Biggest single sell: <b>{usd(d.flow.biggestSellUsd)}</b>.{plan && plan.chartUsd > d.flow.biggestSellUsd && d.flow.biggestSellUsd > 0 ? <> Your bag ({usd(plan.chartUsd)}) is <b className={styles.loss}>{Math.round(plan.chartUsd / d.flow.biggestSellUsd)}x bigger</b> than any recent sell here.</> : ""}</li>}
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

      <footer className={styles.foot}>Data by <a href="https://www.coingecko.com/en/api">CoinGecko API</a> · Sell quotes by Jupiter · Checking is read-only. The sell button opens a Blink that only your own wallet can sign.</footer>
    </main>
  );
}

function ExitPlan({ plan, symbol, mint, raw, sellersLead }: { plan: Plan | null; symbol: string; mint: string; raw: string; sellersLead: boolean }) {
  if (!plan) return <><h2 className={styles.h2}>Your exit plan</h2><p className={styles.note}>Quoting your bag in slices...</p></>;
  if (plan.oneShotUsd == null) return <><h2 className={styles.h2}>Your exit plan</h2><p className={styles.verdict}>No route can buy your {symbol} right now, in one piece or in slices.</p></>;
  const { perHour, from } = plan.pace;
  // Only plans buyers can absorb within a week count; the rest are promises nobody can collect.
  const best = bestPlan(plan.options, perHour);
  const slow = best ? null : fastestPlan(plan.options, perHour);
  const paceText = from === "trades"
    ? <>CoinGecko trades show about {usd(perHour * 24)} a day of buys over $100 in the main pool</>
    : <>At {usd(plan.volume24h)} 24h volume (CoinGecko), buyers bring roughly {usd(perHour * 24)} a day</>;
  const sliceOut = best ? best.totalUsd / best.n : 0;
  const sliceCostPct = best ? ((best.sliceUsd - sliceOut) / best.sliceUsd) * 100 : 0;
  return (
    <>
      <h2 className={styles.h2}>Your exit plan</h2>
      <p className={styles.verdict}>
        {best
          ? <>Sell in <b>{best.n} slices over ~{duration(best.hours)}</b> and get up to <b className={styles.real}>{usd(best.gainUsd)} more</b> ({usd(best.totalUsd)} vs {usd(plan.oneShotUsd)} in one sell).</>
          : slow
            ? <>Too thin to fix by slicing: {slow.n} slices would need {Number.isFinite(slow.hours) ? <><b className={styles.loss}>~{duration(slow.hours)}</b> of buying</> : <>buyers, and <b className={styles.loss}>none</b> showed up in the last 24h</>}. One sell now gets {usd(plan.oneShotUsd)} ({costText(plan.chartUsd, plan.oneShotUsd)}).</>
            : <>Slicing barely helps here: one sell gets {usd(plan.oneShotUsd)}. Liquidity is deep enough for your size.</>}
      </p>
      {best && sellersLead && <p className={styles.loss}><b>Sellers lead right now:</b> recent sells over $100 outweigh buys in the main pool, so the price may not recover between slices and the plan can take longer and pay less.</p>}
      {(best || slow) && perHour > 0 && (
        <p className={styles.note}>
          Best case: it assumes the price fully recovers between slices, and only new buyers make that happen. {paceText}, so each slice&apos;s USDC takes
          about {duration((best ?? slow)!.hours / ((best ?? slow)!.n - 1))} of buying to flow back in. We only suggest plans that finish within {duration(MAX_PLAN_HOURS)}. If sellers outnumber buyers, expect less.
        </p>
      )}
      {best && (sliceCostPct <= 20
        ? (
          <p>
            <a className={styles.share} target="_blank" rel="noreferrer"
              href={`https://dial.to/?action=${encodeURIComponent(`solana-action:${location.origin}/api/actions/sell?mint=${mint}&raw=${raw}`)}`}>
              Sell 1/{best.n} now: ~{usd(sliceOut)} ({pct(sliceCostPct)})
            </a>
            <span className={styles.note}> Opens a Blink: your wallet signs a Jupiter swap of one slice into USDC. Expected cost of this slice: {costText(best.sliceUsd, sliceOut)}. Bag Check never holds your keys.</span>
          </p>
        )
        : <p className={styles.note}>Even one slice comes out at {costText(best.sliceUsd, sliceOut)}, so there is no sell button here. Smaller sells or waiting for more buyers lose less.</p>)}
      <table className={styles.table}>
        <thead><tr><th>Slices</th><th>Each slice</th><th>Total you get</th><th>vs one sell</th><th>Buying time</th></tr></thead>
        <tbody>
          <tr><td>1</td><td>{usd(plan.chartUsd)}</td><td>{usd(plan.oneShotUsd)}</td><td></td><td>now</td></tr>
          {plan.options.map((o) => (
            <tr key={o.n}><td>{o.n}</td><td>{usd(o.sliceUsd)}</td><td>{usd(o.totalUsd)}</td><td className={o.gainUsd > 0 ? styles.real : ""}>{o.gainUsd >= 0 ? "+" : "-"}{usd(Math.abs(o.gainUsd))}</td><td className={planHours(o, perHour) > MAX_PLAN_HOURS ? styles.loss : ""}>{duration(planHours(o, perHour))}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
