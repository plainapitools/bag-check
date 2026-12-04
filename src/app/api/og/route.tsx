import { ImageResponse } from "next/og";

// Share card. Numbers come from the share link; the page itself re-checks live.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const chart = Number(q.get("c") ?? 0), real = Number(q.get("r") ?? 0);
  const who = (q.get("n") ?? "").slice(0, 24);
  const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  const loss = chart > 0 ? Math.round(((chart - real) / chart) * 100) : 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 72, background: "#0b0d10", color: "#e8eaed", fontSize: 40 }}>
        <div style={{ color: "#8a9099", fontSize: 32 }}>{who ? `${who}'s wallet says` : "My wallet says"}</div>
        <div style={{ fontSize: 96, fontWeight: 700, textDecoration: "line-through", color: "#8a9099" }}>{usd(chart)}</div>
        <div style={{ color: "#8a9099", fontSize: 32, marginTop: 24 }}>Selling it all for USDC right now gets</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 32 }}>
          <div style={{ fontSize: 120, fontWeight: 800, color: "#5df2a3" }}>{usd(real)}</div>
          <div style={{ fontSize: 56, fontWeight: 700, color: "#ff6b6b" }}>{`-${loss}%`}</div>
        </div>
        <div style={{ marginTop: "auto", fontSize: 26, color: "#8a9099" }}>Bag Check · live Jupiter quotes · Data by CoinGecko API</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
