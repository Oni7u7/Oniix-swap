"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * true si la media query coincide. En SSR y en el primer render del cliente devuelve
 * `serverValue` (false por defecto), así la hidratación no choca.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue
  );
}

/** Teléfonos: el layout de una columna del mockup (< 600 px). */
export function useIsPhone(): boolean {
  return useMediaQuery("(max-width: 599px)");
}
