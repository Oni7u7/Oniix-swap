"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { darkTheme, RainbowKitProvider, type Theme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";

/** Tema de RainbowKit con la paleta de la landing: cornalina como acento, sin el azul por defecto. */
const base = darkTheme({
  accentColor: "#ff6a3d",
  accentColorForeground: "#0a0a0b",
  borderRadius: "small",
  overlayBlur: "small",
});
const oniixTheme: Theme = {
  ...base,
  colors: {
    ...base.colors,
    modalBackground: "#141416",
    modalBorder: "rgba(238, 234, 226, 0.28)",
    modalText: "#eeeae2",
    modalTextSecondary: "#9b978f",
    modalTextDim: "rgba(238, 234, 226, 0.4)",
    modalBackdrop: "rgba(5, 5, 6, 0.72)",
    generalBorder: "rgba(238, 234, 226, 0.12)",
    generalBorderDim: "rgba(238, 234, 226, 0.06)",
    menuItemBackground: "rgba(238, 234, 226, 0.06)",
    actionButtonSecondaryBackground: "rgba(238, 234, 226, 0.06)",
    closeButton: "#9b978f",
    closeButtonBackground: "rgba(238, 234, 226, 0.06)",
    profileForeground: "#141416",
    profileAction: "rgba(238, 234, 226, 0.06)",
    profileActionHover: "rgba(238, 234, 226, 0.1)",
    connectButtonBackground: "#141416",
    connectButtonInnerBackground: "#1b1b1e",
    connectButtonText: "#eeeae2",
    selectedOptionBorder: "rgba(238, 234, 226, 0.28)",
  },
  fonts: { body: "var(--font-geist-sans), system-ui, sans-serif" },
  radii: { ...base.radii, modal: "4px", modalMobile: "4px", menuButton: "2px", actionButton: "2px", connectButton: "2px" },
};

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={oniixTheme} locale="es-419" modalSize="compact" appInfo={{ appName: "Oniix Swap" }}>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
