import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "App · Oniix Swap",
  description: "Swap tokens en Ethereum, Base, Optimism, Polygon y Arbitrum vía Uniswap",
};

/**
 * wagmi + RainbowKit solo se montan bajo /swap: la landing (/) no carga el JS de wallets.
 */
export default function SwapLayout({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}
