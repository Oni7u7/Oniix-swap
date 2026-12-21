"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";

/**
 * Una sola fuente de verdad para "¿esta página se mueve?".
 *
 * - El estado vive en <html data-motion="full|reduced">. Lo fija MOTION_PREF_SCRIPT (inline,
 *   antes de pintar) para que CSS y JS lo lean sin parpadeo.
 * - La elección explícita del usuario (toggle del footer) se guarda en localStorage y gana
 *   sobre el SO; sin elección, se sigue prefers-reduced-motion en vivo.
 */
const STORAGE_KEY = "oniix-motion";
const MQ = "(prefers-reduced-motion: reduce)";

export const MOTION_PREF_SCRIPT = `(function(){var d=document.documentElement;var os=false;try{os=matchMedia('${MQ}').matches}catch(e){}try{var s=localStorage.getItem('${STORAGE_KEY}');d.dataset.motion=s?s:(os?'reduced':'full')}catch(e){d.dataset.motion=os?'reduced':'full'}})();`;

const listeners = new Set<() => void>();

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function apply(reduced: boolean) {
  document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia(MQ);
  const onChange = () => {
    if (readStored() === null) apply(mq.matches);
  };
  mq.addEventListener("change", onChange);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onChange);
  };
}

const getSnapshot = () => document.documentElement.dataset.motion === "reduced";
// En el servidor no sabemos la preferencia: se asume movimiento completo y el CSS
// (que lee data-motion, ya fijado por el script inline) evita el flash.
const getServerSnapshot = () => false;

interface MotionPrefValue {
  reduced: boolean;
  setReduced: (reduced: boolean) => void;
}

const MotionPrefContext = createContext<MotionPrefValue>({ reduced: false, setReduced: () => {} });

export function useMotionPref() {
  return useContext(MotionPrefContext);
}

export function MotionPrefProvider({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setReduced = useCallback((next: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, next ? "reduced" : "full");
    } catch {
      /* modo privado: solo para esta visita */
    }
    apply(next);
  }, []);

  const value = useMemo(() => ({ reduced, setReduced }), [reduced, setReduced]);

  return (
    <MotionPrefContext.Provider value={value}>
      <MotionConfig reducedMotion={reduced ? "always" : "never"}>
        <LazyMotion features={domAnimation} strict>
          {children}
        </LazyMotion>
      </MotionConfig>
    </MotionPrefContext.Provider>
  );
}
