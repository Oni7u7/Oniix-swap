import type { Metadata } from "next";
import type { ReactNode } from "react";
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
  title: "Oniix Swap",
  description: "Swap tokens en Ethereum, Base, Optimism, Polygon y Arbitrum vía Uniswap",
};

/**
 * Layout raíz mínimo: fuentes y estilos globales. Los providers de wallet viven en
 * app/swap/layout.tsx para que la landing (/) no cargue wagmi ni RainbowKit.
 * suppressHydrationWarning: la landing fija data-motion en <html> con un script inline
 * antes de hidratar (preferencia de movimiento reducido sin parpadeo).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
