import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "猫の集会",
  description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
  openGraph: {
    title: "猫の集会",
    description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
    images: ["/rooms/washitsu-kotatsu.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "猫の集会",
    description: "こたつと縁側のある和室に、みんなの猫が集まるゆるい仮想空間です。",
    images: ["/rooms/washitsu-kotatsu.jpg"],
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
