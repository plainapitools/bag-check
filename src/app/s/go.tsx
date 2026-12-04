"use client";
import { useEffect } from "react";

// Crawlers read the share card from /s; people get sent on to the live check.
export default function Go({ wallet }: { wallet: string }) {
  useEffect(() => { location.replace(`/?w=${encodeURIComponent(wallet)}`); }, [wallet]);
  return null;
}
