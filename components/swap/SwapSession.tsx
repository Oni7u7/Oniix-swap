"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { isBusyStep, useSwap } from "@/lib/hooks/useSwap";

type SwapSessionValue = ReturnType<typeof useSwap> & {
  /** Hay un swap en curso: el header deshabilita el cambio de red y el panel se bloquea. */
  isBusy: boolean;
};

const SwapSessionContext = createContext<SwapSessionValue | null>(null);

/**
 * La máquina del swap vive acá (y no en el panel) porque el header también la necesita:
 * durante un swap el botón de red queda deshabilitado.
 */
export function SwapSessionProvider({ children }: { children: ReactNode }) {
  const { state, executeSwap, reset } = useSwap();
  const value = useMemo(
    () => ({ state, executeSwap, reset, isBusy: isBusyStep(state.step) }),
    [state, executeSwap, reset]
  );
  return <SwapSessionContext.Provider value={value}>{children}</SwapSessionContext.Provider>;
}

export function useSwapSession(): SwapSessionValue {
  const value = useContext(SwapSessionContext);
  if (!value) throw new Error("useSwapSession debe usarse dentro de <SwapSessionProvider>");
  return value;
}
