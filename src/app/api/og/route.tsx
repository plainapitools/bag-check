import { ImageResponse } from "next/og";
import { signed } from "@/lib/data";

const DEMO_NAMES = ["toly.sol", "Memecoin whale", "Airdrop junk", "Stablecoin wallet"];

// Share card. Numbers render only when /api/share signed them; anything else gets the default card.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const ok = signed(`${q.get("w")}|${q.get("c")}|${q.get("r")}|${q.get("n") ?? ""}`, q.get("s"));
  const chart = ok ? Number(q.get("c")) : 0, real = ok ? Number(q.get("r")) : 0;
  const who = DEMO_NAMES.includes(q.get("n") ?? "") ? q.get("n")! : "";
  const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  const loss = chart > 0 ? Math.round(((chart - real) / chart) * 100) : 0;
  const lossText = loss > 0 ? `-${loss}%` : loss < 0 ? `+${-loss}%` : "0%";
  if (!(chart > 0) || !(real >= 0)) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 72, background: "#0b0d10", color: "#e8eaed" }}>
          <div style={{ fontSize: 88, fontWeight: 800 }}>Your wallet lies.</div>
          <div style={{ fontSize: 40, color: "#8a9099", marginTop: 16 }}>Bag Check shows what you can actually sell it for.</div>
          <div style={{ marginTop: "auto", fontSize: 26, color: "#8a9099" }}>Bag Check · live Jupiter quotes · Data by CoinGecko API</div>
        </div>
      ),
      { width: 1200, height: 630 },
    );
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 72, background: "#0b0d10", color: "#e8eaed", fontSize: 40 }}>
        <div style={{ color: "#8a9099", fontSize: 32 }}>{who ? (who.endsWith("wallet") ? `${who} says` : `${who}'s wallet says`) : "My wallet says"}</div>
        <div style={{ fontSize: 96, fontWeight: 700, textDecoration: "line-through", color: "#8a9099" }}>{usd(chart)}</div>
        <div style={{ color: "#8a9099", fontSize: 32, marginTop: 24 }}>Selling it all for USDC right now gets</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 32 }}>
          <div style={{ fontSize: 120, fontWeight: 800, color: "#5df2a3" }}>{usd(real)}</div>
          <div style={{ fontSize: 56, fontWeight: 700, color: loss > 0 ? "#ff6b6b" : "#5df2a3" }}>{lossText}</div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 26, color: "#8a9099" }}>Bag Check · live Jupiter quotes · Data by CoinGecko API</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
