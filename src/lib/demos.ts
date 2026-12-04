// Public wallets for one-click demos. The server also uses this to name a wallet on its share card.
export const DEMOS: { label: string; wallet: string }[] = [
  { label: "toly.sol", wallet: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY" },
  { label: "Memecoin whale", wallet: "B3vXsrHp95y5N5qvqTVt1Gzs1gLnWJCCo7E29kGiJJNH" },
  { label: "Airdrop junk", wallet: "gasAx5Y917MYdmdnwiomwYDhmDKNGDJnN1MmEbxVdVw" },
  { label: "Stablecoin wallet", wallet: "BkbtvEGSyCqChwzwA9KJFWdLd4RwW9Ps78WUgpQ1Qrun" },
];

export const demoLabel = (wallet: string) => DEMOS.find((d) => d.wallet === wallet)?.label ?? "";
