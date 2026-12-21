"use client";

import { SwapHeader } from "./SwapHeader";
import { SwapSessionProvider } from "./SwapSession";
import { SwapWorkspace } from "./SwapWorkspace";

/** Parte interactiva de /swap: header (red y wallet) y espacio de trabajo comparten la sesión del swap. */
export function SwapShell() {
  return (
    <SwapSessionProvider>
      <SwapHeader />
      <main id="swap" className="sw-main sw-wrap" tabIndex={-1}>
        <h1 className="sw-sr">Oniix Swap · Intercambiar tokens</h1>
        <SwapWorkspace />
      </main>
    </SwapSessionProvider>
  );
}
