"use client";
import { useEffect, useState } from "react";
import styles from "./blink.module.css";

type Action = { icon: string; title: string; description: string; label: string; links?: { actions: { label: string; href: string }[] } };

// Preview of how a wallet or X renders our Blink: read-only, the buttons sign nothing here.
export default function BlinkPreview() {
  const [a, setA] = useState<Action | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const q = new URLSearchParams({ mint: p.get("mint") ?? "", ...(p.get("raw") ? { raw: p.get("raw")! } : {}) });
    fetch(`/api/actions/sell?${q}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) setErr(j.message ?? "Could not load the Blink"); else setA(j); })
      .catch(() => setErr("Could not load the Blink"));
  }, []);
  return (
    <main className={styles.wrap}>
      {err && <p className={styles.err}>{err}</p>}
      {!a && !err && <p className={styles.cap}>Loading the Blink...</p>}
      {a && (
        <>
          <div className={styles.card}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.icon} alt="" className={styles.icon} />
            <div className={styles.body}>
              <div className={styles.domain}>{location.host}</div>
              <h1>{a.title}</h1>
              <p>{a.description}</p>
              <div className={styles.btns}>
                {(a.links?.actions ?? []).map((l) => <button key={l.href} type="button">{l.label}</button>)}
              </div>
            </div>
          </div>
          <p className={styles.cap}>Blink preview: your wallet shows these buttons; you sign there.</p>
        </>
      )}
    </main>
  );
}
