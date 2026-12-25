import type { Metadata } from "next";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://neko-shukai-eta.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "猫の集会",
  description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
  openGraph: {
    title: "猫の集会",
    description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
    url: "/",
    siteName: "猫の集会",
    locale: "ja_JP",
    type: "website",
    images: [
      {
        url: "/rooms/og-washitsu-kotatsu.jpg",
        width: 1200,
        height: 630,
        alt: "こたつと縁側のある和室に集まる猫たち",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "猫の集会",
    description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
    images: ["/rooms/og-washitsu-kotatsu.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
