"use client";
import { useEffect, useState } from "react";
import styles from "./page.module.css";

type Info = { name: string; symbol: string; image?: string; holdersCount?: number; top10Pct?: number; mintAuthority: boolean; freezeAuthority: boolean };
type Row = { mint: string; raw: string; decimals: number; amount: number; price: number; chartUsd: number; info: Info | null; stable: boolean };
type Quote = { usdOut: number; priceImpactPct: number; hops: number } | { error: string };
type Bag = { wallet: string; rows: Row[]; hidden: { count: number; chartUsd: number }; unpriced: number };

const usd = (n: number) =>
  n >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(n < 10 ? 2 : 0)}`;
const pct = (cost: number) => `${cost > 0 ? "-" : cost < 0 ? "+" : ""}${Math.abs(cost).toFixed(1)}%`;

// Real mints of tickers that scam airdrops copy.
const KNOWN: Record<string, string> = {
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  SOL: "So11111111111111111111111111111111111111112",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
};

// Public wallets for one-click demos.
const DEMOS: { label: string; wallet: string }[] = [
  { label: "toly.sol", wallet: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY" },
  { label: "Memecoin whale", wallet: "4VRrnbtSs4yEKtsaqRXBu2evq9rhp3utXDsRgm16k5dd" },
  { label: "Airdrop junk", wallet: "gasAx5Y917MYdmdnwiomwYDhmDKNGDJnN1MmEbxVdVw" },
  { label: "Stablecoin wallet", wallet: "BkbtvEGSyCqChwzwA9KJFWdLd4RwW9Ps78WUgpQ1Qrun" },
];

function risks(info: Info | null, mint: string): string[] {
  if (!info) return [];
  const r: string[] = [];
  const real = KNOWN[info.symbol?.toUpperCase()];
  if (real && real !== mint) r.push(`Fake ${info.symbol.toUpperCase()}`);
  if (Object.values(KNOWN).includes(mint)) return r;
  if (info.holdersCount != null && info.holdersCount < 100) r.push(`Only ${info.holdersCount} holders`);
  if (info.mintAuthority) r.push("Dev can still mint");
  if (info.freezeAuthority) r.push("Dev can freeze");
  if (info.top10Pct != null && info.top10Pct > 50) r.push(`Top 10 hold ${Math.round(info.top10Pct)}%`);
  return r;
}

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [bag, setBag] = useState<Bag | null>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Share links land on /?w=ADDR: run the check right away.
  useEffect(() => {
    const w = new URLSearchParams(location.search).get("w");
    if (w) { setWallet(w); check(undefined, w); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function share() {
    const demo = DEMOS.find((d) => d.wallet === bag?.wallet);
    const total = real + (chart - chartQuoted);
    const link = `${location.origin}/s?${new URLSearchParams({ w: bag!.wallet, c: String(Math.round(chart)), r: String(Math.round(total)), n: demo?.label ?? "" })}`;
    const text = `${demo ? `${demo.label}'s` : "My"} wallet says ${usd(chart)}. Selling it all right now gets ${usd(total)} (${pct(lossPct)}).`;
    window.open(`https://x.com/intent/post?${new URLSearchParams({ text, url: link })}`, "_blank");
  }

  async function check(e?: React.FormEvent, addr = wallet) {
    e?.preventDefault();
    setErr(""); setBag(null); setQuotes({}); setBusy(true);
    try {
      const r = await fetch(`/api/bag?wallet=${encodeURIComponent(addr.trim())}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setBag(d);
      // One quote at a time: keeps us inside Jupiter's rate limit and lets the bag "shrink" live.
      for (const row of d.rows as Row[]) {
        const q = await fetch(`/api/exit?mint=${row.mint}&raw=${row.raw}`).then((x) => x.json());
        setQuotes((prev) => ({ ...prev, [row.mint]: q }));
      }
    } catch (e) {
      setErr((e as Error).message || "Something broke");
    } finally {
      setBusy(false);
    }
  }

  const rows = bag?.rows ?? [];
  const chart = rows.reduce((s, r) => s + r.chartUsd, 0);
  // A token with no sell route is worth $0 on exit, not its chart value.
  const quoted = rows.filter((r) => quotes[r.mint]);
  const real = quoted.reduce((s, r) => { const q = quotes[r.mint]; return s + ("usdOut" in q ? q.usdOut : 0); }, 0);
  const chartQuoted = quoted.reduce((s, r) => s + r.chartUsd, 0);
  const lossPct = chartQuoted > 0 ? ((chartQuoted - real) / chartQuoted) * 100 : 0;
  const allDone = quoted.length === rows.length;

  return (
    <main className={styles.main}>
      <header className={styles.head}>
        <h1>Bag Check</h1>
        <p>Your wallet shows chart value. This shows what you would actually get if you sold everything for USDC right now.</p>
      </header>

      <form onSubmit={check} className={styles.form}>
        <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Paste a Solana wallet address" spellCheck={false} />
        <button disabled={busy || !wallet.trim()}>{busy ? "Checking..." : "Check bag"}</button>
      </form>
      <p className={styles.demos}>
        Try:{" "}
        {DEMOS.map((d) => (
          <button key={d.wallet} type="button" disabled={busy} onClick={() => { setWallet(d.wallet); check(undefined, d.wallet); }}>{d.label}</button>
        ))}
      </p>
      {err && <p className={styles.err}>{err}</p>}

      {bag && rows.length === 0 && <p className={styles.note}>No tokens worth $1 or more in this wallet.</p>}
      {bag && rows.length > 0 && (
        <>
          <section className={styles.totals}>
            <div><span>Wallet says</span><b>{usd(chart)}</b></div>
            <div><span>You can actually get</span><b className={styles.real}>{quoted.length ? usd(real + (chart - chartQuoted)) : "..."}</b></div>
            <div><span>{lossPct < 0 ? "Gained on exit" : "Lost to exit"}</span><b className={lossPct > 0 ? styles.loss : styles.real}>{quoted.length ? pct(lossPct) : "..."}</b></div>
          </section>
          {allDone && <p><button type="button" className={styles.share} onClick={share}>Share on X</button></p>}
          <p className={styles.note}>
            {!allDone ? `Quoting ${quoted.length + 1} of ${rows.length}... ` : ""}
            Exit value = live Jupiter sell quote for your full balance into USDC.
            {bag.hidden.count > 0 && ` ${bag.hidden.count} smaller holdings (${usd(bag.hidden.chartUsd)}) not shown.`}
          </p>

          <table className={styles.table}>
            <thead><tr><th>Token</th><th>Chart value</th><th>Exit value</th><th>Exit cost</th><th>Risks</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const q = quotes[r.mint];
                const cost = q && "usdOut" in q ? ((r.chartUsd - q.usdOut) / r.chartUsd) * 100 : null;
                return (
                  <tr key={r.mint}>
                    <td className={styles.tok}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.info?.image && <img src={r.info.image} alt="" width={22} height={22} />}
                      <a href={`/token/${r.mint}?raw=${r.raw}&d=${r.decimals}`}>{r.info?.symbol ?? r.mint.slice(0, 6)}</a>
                      <span className={styles.riskInline}>{risks(r.info, r.mint).join(" · ")}</span>
                    </td>
                    <td>{usd(r.chartUsd)}</td>
                    <td>
                      {!q ? "..." : "error" in q ? <span className={styles.dead}>No route</span> : usd(q.usdOut)}
                      {q && <span className={styles.bar}><i style={{ width: `${"usdOut" in q ? Math.max(0, Math.min(100, (q.usdOut / r.chartUsd) * 100)) : 0}%` }} /></span>}
                    </td>
                    <td className={cost != null && cost > 5 ? styles.loss : ""}>
                      {cost == null ? "" : pct(cost)}
                      {cost != null && cost > 3 && <> <a className={styles.plan} href={`/token/${r.mint}?raw=${r.raw}&d=${r.decimals}`}>Exit plan</a></>}
                    </td>
                    <td className={styles.risk}>{risks(r.info, r.mint).join(" · ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      <footer className={styles.foot}>
        Data by <a href="https://www.coingecko.com/en/api">CoinGecko API</a> · Exit quotes by Jupiter · Balances from Solana RPC · Read-only, never asks you to sign anything.
      </footer>
    </main>
  );
}
