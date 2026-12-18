"use client";

import { useLayoutEffect, type RefObject } from "react";

const DESKTOP_SIZES = [40, 36, 32, 28];
const PHONE_SIZES = [36, 32, 28, 24];

/**
 * Regla de ajuste del mockup para los montos: baja el tamaño en pasos (40→36→32→28 en
 * escritorio, 36→32→28→24 en teléfono) mientras el texto no quepa. Nunca corta ni pone
 * puntos suspensivos. En ≤ 359 px, si 24 px tampoco cabe, el pill baja debajo del monto
 * (data-wrap en la fila) y el monto vuelve a ajustarse desde 36 px en todo el ancho.
 * Los cambios de tamaño son instantáneos (sin transición de font-size).
 */
export function useFitText(
  textRef: RefObject<HTMLElement | null>,
  rowRef: RefObject<HTMLElement | null>,
  value: string
): void {
  useLayoutEffect(() => {
    const el = textRef.current;
    const row = rowRef.current;
    if (!el || !row) return;

    const fit = () => {
      const phone = window.matchMedia("(max-width: 599px)").matches;
      const narrow = window.matchMedia("(max-width: 359px)").matches;
      const sizes = phone ? PHONE_SIZES : DESKTOP_SIZES;
      const tryFit = (list: number[]) => {
        for (const size of list) {
          el.style.fontSize = `${size}px`;
          if (el.scrollWidth <= el.clientWidth + 0.5) return true;
        }
        return false;
      };
      row.dataset.wrap = "false";
      if (!tryFit(sizes) && narrow) {
        row.dataset.wrap = "true";
        tryFit(PHONE_SIZES);
      }
    };

    fit();
    window.addEventListener("resize", fit);
    // Con la fuente real cargada el ancho cambia: volver a medir.
    void document.fonts?.ready.then(fit);
    return () => window.removeEventListener("resize", fit);
  }, [textRef, rowRef, value]);
}
