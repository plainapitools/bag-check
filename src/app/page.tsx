"use client";
import { useEffect, useState } from "react";
import styles from "./page.module.css";
import { pct, totals, usd, type Quote } from "@/lib/money";

type Info = { name: string; symbol: string; image?: string; holdersCount?: number; top10Pct?: number; mintAuthority: boolean; freezeAuthority: boolean };
type Row = { mint: string; raw: string; decimals: number; amount: number; price: number; chartUsd: number; info: Info | null; stable: boolean };
type Bag = { wallet: string; rows: Row[]; hidden: { count: number; chartUsd: number }; unpriced: number };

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

  // The server re-checks balances and its own signed quotes, then signs the numbers for the share card.
  async function share() {
    const demo = DEMOS.find((d) => d.wallet === bag?.wallet);
    const win = window.open("", "_blank"); // open now, before the await, so popup blockers allow it
    const r = await fetch("/api/share", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: bag!.wallet, name: demo?.label ?? "", quotes: rows.map((row) => ({ mint: row.mint, raw: row.raw, ...quotes[row.mint] })) }),
    });
    const d = await r.json().catch(() => ({ error: "Could not build the share link right now." }));
    if (!r.ok) { win?.close(); setErr(d.error); return; }
    const text = `${!demo ? "My wallet" : demo.label.endsWith("wallet") ? demo.label : `${demo.label}'s wallet`} says ${usd(d.c)}. Selling it all right now gets ${usd(d.r)} (${pct(((d.c - d.r) / d.c) * 100)}).`;
    const intent = `https://x.com/intent/post?${new URLSearchParams({ text, url: location.origin + d.url })}`;
    if (win) win.location.href = intent; else location.href = intent;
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
  const { chart, quotedCount, exitUsd, lossPct, allDone } = totals(rows, quotes);

  return (
    <main className={styles.main}>
      <header className={styles.head}>
        <h1>Bag Check</h1>
        <p><b>Your wallet lies.</b> It shows chart value. Bag Check shows what you would actually get if you sold everything for USDC right now.</p>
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
            <div><span>You can actually get</span><b className={styles.real}>{quotedCount ? usd(exitUsd) : "..."}</b></div>
            <div><span>{lossPct < 0 ? "Gained on exit" : "Lost to exit"}</span><b className={lossPct > 0 ? styles.loss : styles.real}>{quotedCount ? pct(lossPct) : "..."}</b></div>
          </section>
          {allDone && <p><button type="button" className={styles.share} onClick={share}>Share on X</button></p>}
          <p className={styles.note}>
            {!allDone ? `Quoting ${quotedCount + 1} of ${rows.length}... ` : ""}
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
                      <a href={`/token/${r.mint}?raw=${r.raw}`}>{r.info?.symbol ?? r.mint.slice(0, 6)}</a>
                      <span className={styles.riskInline}>{risks(r.info, r.mint).join(" · ")}</span>
                    </td>
                    <td>{usd(r.chartUsd)}</td>
                    <td>
                      {!q ? "..." : "error" in q ? <span className={styles.dead}>No route</span> : usd(q.usdOut)}
                      {q && <span className={styles.bar}><i style={{ width: `${"usdOut" in q ? Math.max(0, Math.min(100, (q.usdOut / r.chartUsd) * 100)) : 0}%` }} /></span>}
                    </td>
                    <td className={cost != null && cost > 5 ? styles.loss : ""}>
                      {cost == null ? "" : pct(cost)}
                      {cost != null && cost > 3 && <> <a className={styles.plan} href={`/token/${r.mint}?raw=${r.raw}`}>Exit plan</a></>}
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
        Data by <a href="https://www.coingecko.com/en/api">CoinGecko API</a> · Exit quotes by Jupiter · Balances from Solana RPC · Checking needs no wallet connection. The only thing you can sign is an optional sell Blink, in your own wallet.
      </footer>
    </main>
  );
}
