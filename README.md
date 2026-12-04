# Bag Check

**Your wallet shows chart value. Bag Check shows what you would actually get if you sold now.**

On long-tail Solana tokens, the price on the chart is not what you can sell for. Liquidity is thin, so a
$5K position can come back as $3.5K the moment you try to exit. Bag Check answers the question a trader
actually has before and after buying: *how much of this can I get out, right now?*

**Live demo: https://bag-check-sooty.vercel.app** (one-click demo wallets on the home page, including toly.sol).

![Bag Check on toly.sol: wallet says $1.18M, selling it all gets $200K](docs/wallet.jpg)

![Exit plan for a $23K LEAN bag: 16 slices get up to $4.5K more than one sell](docs/exit-plan.jpg)

Built for the Superteam x CoinGecko **Long Tail** hackathon (Trading & Financial Markets track).

## What it does

**Bag Check (wallet view).** Paste any Solana wallet address. For its 15 largest holdings it shows:
- **Chart value**: balance x CoinGecko on-chain price.
- **Exit value**: a live Jupiter quote for selling the *whole* balance into USDC.
- **Exit cost**: the gap between the two, per token and for the whole wallet.
- **Risk flags**: active mint or freeze authority, top-10 holder concentration, and fake tickers
  (scam airdrops that copy USDC/USDT/SOL/JUP/BONK names).
- Tokens with no sell route count as **$0**, not chart value.
- **Share on X**: a share link whose preview card shows "wallet says $X, selling gets $Y".

**Exit check (token view).** Click any token to see:
- **Your exit plan** (when opened from a wallet): your balance quoted as 1, 2, 4, 8 and 16 slices, the
  extra dollars slicing gets you, and how far apart to space slices, from the token's 24h volume.
- **What real traders just did**: recent sells and buys over $100 in the main pool, buy/sell pressure,
  and how your bag compares to the biggest recent sell.
- **Max sell size** at 1%, 5% and 10% exit cost.
- A **sell ladder**: what $25 / $100 / $1K / $5K / $25K / $100K sells really return.
- **Holder concentration** and authorities: who could exit before you.
- **Where the liquidity sits**: its top pools by liquidity and 24h volume.

Read-only. It never asks you to connect or sign anything.

## How CoinGecko is used

All market data comes from the CoinGecko on-chain API (shown as "Data by CoinGecko API" on every page):
- `GET /onchain/simple/networks/solana/token_price/{addresses}`: USD prices for every token in the wallet (chart value).
- `GET /onchain/networks/solana/tokens/{address}/info`: name, symbol, image, holder count and top-10 holder share, mint and freeze authority, GT score.
- `GET /onchain/networks/solana/tokens/{address}/pools`: the token's pools, DEX, liquidity and 24h volume. The volume sets how far apart exit-plan slices should be.
- `GET /onchain/networks/solana/pools/{pool}/trades`: recent real trades over $100 in the main pool: sell vs buy pressure and the biggest recent sell, compared with your bag.

## How Solana is used

- **Solana RPC** `getTokenAccountsByOwner` (SPL Token and Token-2022) and `getBalance` read the wallet's real balances.
- **Solana RPC** `getAccountInfo` reads a mint's decimals.
- **Jupiter** (Solana's swap router) `GET https://api.jup.ag/swap/v1/quote` prices a real sell of each balance across every Solana DEX. Exit values come from Jupiter's router and not from pool math, because many Solana pools use concentrated liquidity, where simple x*y=k math is wrong.

- **Solana Action / Blink** `GET|POST /api/actions/sell?mint=...` (+ `/actions.json`): "Sell 1/16, 1/8 or 1/4 of your bag". On POST it reads the signer's balance over RPC, gets a Jupiter quote and swap transaction for that slice, and returns it unsigned for the user's wallet to sign. Works in any Blink client, e.g. `https://dial.to/?action=solana-action:https://bag-check-sooty.vercel.app/api/actions/sell?mint=<MINT>`.

## Run it

```bash
cp .env.example .env.local   # add your CoinGecko key
npm install
npm run dev                  # http://localhost:3000
```

Checks for the money math (wallet totals, no-route tokens counted as $0, gain/loss signs, exit-capacity
interpolation). Node 22.6+:

```bash
npm run check
```

## Stack

Next.js (App Router) on Vercel. API routes proxy every call, so API keys never reach the browser. Quotes
run one at a time, which keeps the app inside Jupiter's rate limit and lets the bag "shrink" live on screen.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
