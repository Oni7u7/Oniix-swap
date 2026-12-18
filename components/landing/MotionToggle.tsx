"use client";

import { useMotionPref } from "./MotionPref";

/** Salida de emergencia visible (patrón toggle-movimiento-reducido). */
export function MotionToggle() {
  const { reduced, setReduced } = useMotionPref();
  return (
    <button
      type="button"
      className="ox-toggle ox-rollhost"
      aria-pressed={reduced}
      onClick={() => setReduced(!reduced)}
    >
      <span>Reducir movimiento</span>
      <span className="ox-toggle__state" suppressHydrationWarning>
        {reduced ? "[sí]" : "[no]"}
      </span>
    </button>
  );
}
