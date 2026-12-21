"use client";

import { m } from "motion/react";
import type { ElementType } from "react";
import { useMotionPref } from "./MotionPref";

/**
 * Reveal por líneas con máscara (patrón reveal-lineas-splittext). Las líneas se escriben a
 * mano en `lines` (sin medir), así cada línea sube dentro de su propia máscara.
 * El texto completo queda en el DOM; con movimiento reducido no hay transform.
 */
export function Reveal({
  as: Tag = "h2",
  lines,
  className,
  id,
}: {
  as?: ElementType;
  lines: string[];
  className?: string;
  id?: string;
}) {
  const { reduced } = useMotionPref();
  return (
    <Tag className={className} id={id}>
      {lines.map((line, i) => (
        <span key={i} className="ox-line">
          {reduced ? (
            <span>{line}</span>
          ) : (
            <m.span
              initial={{ y: "105%" }}
              whileInView={{ y: "0%" }}
              viewport={{ once: true, margin: "0px 0px -12% 0px" }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: i * 0.08 }}
            >
              {line}
            </m.span>
          )}{" "}
        </span>
      ))}
    </Tag>
  );
}
