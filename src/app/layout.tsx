import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://bag-check-sooty.vercel.app"),
  title: "Bag Check",
  description: "What your Solana bag is really worth if you sell it now. Data by CoinGecko API.",
  openGraph: { title: "Bag Check: your wallet lies.", description: "What your Solana bag is really worth if you sell it now.", images: ["/api/og"] },
  twitter: { card: "summary_large_image", title: "Bag Check: your wallet lies.", images: ["/api/og"] },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        {children}
      </body>
    </html>
  );
}
