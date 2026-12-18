"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { animate } from "motion/react";
import { useMotionPref } from "./MotionPref";

/**
 * Firma de movimiento del sitio: "el intercambio".
 * Los dos tokens del titular cambian de lugar siguiendo un arco (Bézier cuadrática con
 * ease-swap) y después entra un par nuevo con una rueda de texto.
 *
 * Decorativo (aria-hidden): el <h1> real lleva un texto estable para lectores de pantalla.
 * Con movimiento reducido el titular queda quieto en el primer par.
 */

type Pair = readonly [string, string];

const HOLD_MS = 2600;
const SWAP_S = 0.9;
const EASE_SWAP = [0.7, 0, 0.2, 1] as const;

interface SlotText {
  cur: string;
  prev: string | null;
  key: number;
}

export function HeroSwap({ pairs, delay = 0 }: { pairs: readonly Pair[]; delay?: number }) {
  const { reduced } = useMotionPref();
  const rootRef = useRef<HTMLSpanElement>(null);
  const slotA = useRef<HTMLSpanElement>(null);
  const slotB = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);

  // slot A = línea 1 ("Cambia ___"), slot B = línea 2 ("por ___.")
  const [a, setA] = useState<SlotText>({ cur: pairs[0][0], prev: null, key: 0 });
  const [b, setB] = useState<SlotText>({ cur: pairs[0][1], prev: null, key: 0 });

  // Para el FLIP del punto final y el reset de transforms tras confirmar un cambio
  const pending = useRef<{ resetSlots: boolean; dotFrom: number | null }>({ resetSlots: false, dotFrom: null });

  useLayoutEffect(() => {
    const p = pending.current;
    if (p.resetSlots) {
      p.resetSlots = false;
      if (slotA.current) slotA.current.style.transform = "";
      if (slotB.current) slotB.current.style.transform = "";
    }
    if (p.dotFrom !== null && dotRef.current) {
      const d = p.dotFrom - dotRef.current.getBoundingClientRect().left;
      p.dotFrom = null;
      if (Math.abs(d) > 0.5) {
        dotRef.current.animate([{ transform: `translateX(${d}px)` }, { transform: "none" }], {
          duration: 600,
          easing: "cubic-bezier(.16,1,.3,1)",
        });
      }
    }
  });

  useEffect(() => {
    if (reduced || pairs.length < 2) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controls: ReturnType<typeof animate> | undefined;
    let inView = true;
    let pairIdx = 0;
    let phase: "swap" | "next" = "swap";

    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
    });
    if (rootRef.current) io.observe(rootRef.current);

    const schedule = (ms: number) => {
      timer = setTimeout(tick, ms);
    };
    const markDot = () => {
      pending.current.dotFrom = dotRef.current?.getBoundingClientRect().left ?? null;
    };

    const doSwap = () => {
      const elA = slotA.current;
      const elB = slotB.current;
      if (!elA || !elB) return schedule(HOLD_MS);
      const rA = elA.getBoundingClientRect();
      const rB = elB.getBoundingClientRect();
      const dx = rB.left - rA.left;
      const dy = rB.top - rA.top;
      // Control de la curva: A se abomba a la derecha, B a la izquierda (dibujan una lente ⇄)
      const bow = Math.max(Math.abs(dy) * 0.55, rA.height * 0.4);
      const cA = { x: dx / 2 + bow, y: dy / 2 };
      const cB = { x: -dx / 2 - bow, y: -dy / 2 };
      const bez = (t: number, c: number, end: number) => 2 * (1 - t) * t * c + t * t * end;

      controls = animate(0, 1, {
        duration: SWAP_S,
        ease: EASE_SWAP,
        onUpdate: (t) => {
          const lift = Math.sin(t * Math.PI) * 0.06;
          elA.style.transform = `translate3d(${bez(t, cA.x, dx)}px, ${bez(t, cA.y, dy)}px, 0) scale(${1 - lift})`;
          elB.style.transform = `translate3d(${bez(t, cB.x, -dx)}px, ${bez(t, cB.y, -dy)}px, 0) scale(${1 + lift})`;
        },
        onComplete: () => {
          if (cancelled) return;
          const tokA = elA.dataset.token ?? "";
          const tokB = elB.dataset.token ?? "";
          pending.current.resetSlots = true;
          markDot();
          setA((s) => ({ cur: tokB, prev: null, key: s.key }));
          setB((s) => ({ cur: tokA, prev: null, key: s.key }));
          phase = "next";
          schedule(HOLD_MS);
        },
      });
    };

    const doNext = () => {
      pairIdx = (pairIdx + 1) % pairs.length;
      const [na, nb] = pairs[pairIdx];
      markDot();
      setA((s) => ({ cur: na, prev: s.cur, key: s.key + 1 }));
      setB((s) => ({ cur: nb, prev: s.cur, key: s.key + 1 }));
      phase = "swap";
      schedule(HOLD_MS);
    };

    function tick() {
      if (cancelled) return;
      if (!inView || document.hidden) return schedule(800);
      if (phase === "swap") doSwap();
      else doNext();
    }

    schedule(HOLD_MS + delay * 1000 + 400);

    const elA = slotA.current;
    const elB = slotB.current;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controls?.stop();
      io.disconnect();
      if (elA) elA.style.transform = "";
      if (elB) elB.style.transform = "";
    };
  }, [reduced, pairs, delay]);

  // Con movimiento reducido: primer par, quieto
  const first: [SlotText, SlotText] = [
    { cur: pairs[0][0], prev: null, key: 0 },
    { cur: pairs[0][1], prev: null, key: 0 },
  ];
  const [showA, showB] = reduced ? first : [a, b];

  return (
    <span ref={rootRef} className="ox-hero__lines" aria-hidden="true">
      <span className="ox-hero__line">
        <Word text="Cambia" delay={delay} />
        <Slot ref={slotA} text={showA} delay={delay + 0.08} />
      </span>
      <span className="ox-hero__line ox-hero__line--2">
        <Word text="por" delay={delay + 0.16} />
        <span className="ox-hero__tail">
          <Slot ref={slotB} text={showB} delay={delay + 0.24} />
          {/* El FLIP va en el contenedor: la máscara de entrada no debe recortar el desplazamiento */}
          <span ref={dotRef} className="ox-word">
            <span className="ox-hero__dot" style={{ "--d": `${delay + 0.32}s` } as CSSProperties}>
              .
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

function Word({ text, delay }: { text: string; delay: number }) {
  return (
    <span className="ox-word">
      <span style={{ "--d": `${delay}s` } as CSSProperties}>{text}</span>
    </span>
  );
}

function Slot({ ref, text, delay }: { ref: Ref<HTMLSpanElement>; text: SlotText; delay: number }) {
  return (
    <span ref={ref} className="ox-slot" data-token={text.cur}>
      <span className="ox-slot__mask">
        {text.prev !== null && text.key > 0 && (
          <span key={`p${text.key}`} className="ox-slot__txt" data-anim="out">
            {text.prev}
          </span>
        )}
        <span
          key={`c${text.key}`}
          className="ox-slot__txt"
          data-anim={text.key > 0 ? "in" : "rise"}
          style={{ "--d": `${delay}s` } as CSSProperties}
        >
          {text.cur}
        </span>
      </span>
    </span>
  );
}
