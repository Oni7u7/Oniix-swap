"use client";

import { m, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useMotionPref } from "./MotionPref";

/**
 * Wordmark gigante del footer cortado en 5 estratos (patrón footer-tipografia-gigante).
 * Al entrar en pantalla los estratos llegan desplazados y se alinean: la piedra se asienta.
 * El 4.º estrato es la veta de cornalina.
 */
export function Wordmark() {
  const ref = useRef<HTMLDivElement>(null);
  const { reduced } = useMotionPref();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });

  return (
    <div ref={ref} className="ox-wordmark" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <Slice key={i} i={i} progress={scrollYProgress} still={reduced} />
      ))}
    </div>
  );
}

const OFFSETS = [-7, 4, -3, 9, -5]; // % del ancho, por estrato

function Slice({ i, progress, still }: { i: number; progress: MotionValue<number>; still: boolean }) {
  const x = useTransform(progress, [0, 1], [`${OFFSETS[i]}%`, "0%"]);
  return (
    <m.span
      className="ox-wordmark__slice"
      data-vein={i === 3}
      style={{ "--i": i, x: still ? "0%" : x } as React.CSSProperties & { x: MotionValue<string> | string }}
    >
      Oniix
    </m.span>
  );
}
