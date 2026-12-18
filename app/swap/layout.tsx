import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MOTION_PREF_SCRIPT, MotionPrefProvider } from "@/components/landing/MotionPref";
import { Providers } from "./providers";
import "./swap.css";

export const metadata: Metadata = {
  title: "Swap · Oniix",
  description:
    "Cambia tokens en Ethereum, Base, Optimism, Polygon y Arbitrum con rutas de Uniswap. Tú firmas desde tu wallet; corre en mainnet, con dinero real.",
  openGraph: {
    title: "Oniix Swap · App",
    description: "Cambia tokens en cinco redes con rutas de Uniswap. No custodial.",
    type: "website",
    locale: "es",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  colorScheme: "dark",
};

/**
 * wagmi + RainbowKit solo se montan bajo /swap: la landing (/) no carga el JS de wallets.
 * La preferencia de movimiento (data-motion en <html>) es la misma que en la landing.
 */
export default function SwapLayout({ children }: { children: ReactNode }) {
  return (
    <MotionPrefProvider>
      <script dangerouslySetInnerHTML={{ __html: MOTION_PREF_SCRIPT }} />
      <Providers>{children}</Providers>
    </MotionPrefProvider>
  );
}
