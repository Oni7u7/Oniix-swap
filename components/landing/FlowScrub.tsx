"use client";

import { m, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState } from "react";
import { useMotionPref } from "./MotionPref";

/**
 * "Del precio a la confirmación": sección fijada con scrub sobre el scroll nativo
 * (patrón seccion-pinned-scrub). Los 4 pasos son el flujo real de lib/hooks/useSwap.ts.
 * La tarjeta es una ILUSTRACIÓN: sin inputs, sin montos, sin precios.
 * Con movimiento reducido no se fija: los 4 pasos quedan visibles y la tarjeta en el final.
 */

export interface FlowStep {
  title: string;
  body: string;
}

interface CardState {
  status: string;
  cta: string;
  done?: boolean;
}

const CARD: CardState[] = [
  { status: "Cotización lista: ruta, mínimo y gas", cta: "Revisar swap" },
  { status: "Aprobando USDC · una sola vez", cta: "Aprobar USDC" },
  { status: "Esperando tu firma en la wallet", cta: "Firmar en tu wallet" },
  { status: "Confirmado en Base", cta: "Ver en Basescan ↗", done: true },
];

export function FlowScrub({ steps, label }: { steps: FlowStep[]; label: string }) {
  const ref = useRef<HTMLElement>(null);
  const { reduced } = useMotionPref();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    const i = Math.min(steps.length - 1, Math.max(0, Math.floor(p * steps.length * 0.999)));
    setActive((prev) => (prev === i ? prev : i));
  });

  const current = reduced ? steps.length - 1 : active;
  const card = CARD[current];

  return (
    <section ref={ref} id="como-funciona" className="ox-flow" aria-labelledby="flow-title">
      <div className="ox-flow__sticky ox-wrap">
        <div className="ox-grid ox-flow__grid">
          <div className="ox-flow__head">
            <p className="ox-label">{label}</p>
            <h2 id="flow-title" className="ox-h2">
              Del precio a la confirmación.
            </h2>
          </div>

          <ol className="ox-steps">
            {steps.map((s, i) => (
              <li key={s.title} className="ox-step" data-active={reduced || i === current}>
                <span className="ox-step__n ox-label">0{i + 1}</span>
                <h3 className="ox-step__title">{s.title}</h3>
                <div className="ox-step__body">
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="ox-flow__card">
            {/* Decorativa: el contenido real son los pasos de la izquierda */}
            <figure className="ox-card" style={{ margin: 0 }} aria-hidden="true">
              <div className="ox-card__top">
                <span className="ox-label">
                  <b>Base</b> · paso {current + 1}/4
                </span>
                <span className="ox-label">Ilustración</span>
              </div>
              <div className="ox-card__bars" aria-hidden="true">
                {steps.map((_, i) => (
                  <Bar key={i} index={i} count={steps.length} progress={scrollYProgress} full={reduced} />
                ))}
              </div>

              <div className="ox-card__field">
                <div>
                  <span className="ox-label">Pagas</span>
                  <span className="ox-skel" style={{ width: 96 }} />
                </div>
                <span className="ox-card__token">
                  <i aria-hidden="true" />
                  USDC
                </span>
              </div>
              <div
                className="ox-card__swapicon"
                aria-hidden="true"
                style={{ transform: `rotate(${current * 180}deg)` }}
              >
                ⇅
              </div>
              <div className="ox-card__field">
                <div>
                  <span className="ox-label">Recibes</span>
                  <span className="ox-skel" style={{ width: 128 }} />
                </div>
                <span className="ox-card__token ox-card__token--accent">
                  <i aria-hidden="true" />
                  ETH
                </span>
              </div>

              <div className="ox-card__details">
                {["Precio", "Mínimo a recibir", "Gas estimado"].map((k, i) => (
                  <div key={k}>
                    <span>{k}</span>
                    <span className="ox-skel" style={{ width: 64 + i * 18 }} />
                  </div>
                ))}
              </div>

              <figcaption className="ox-card__status" data-done={!!card.done}>
                <span className="ox-card__pulse" aria-hidden="true" />
                <span key={card.status} className="ox-card__swap-txt">
                  {card.status}
                </span>
              </figcaption>
              <div className="ox-card__cta" data-done={!!card.done}>
                <span key={card.cta} className="ox-card__swap-txt">
                  {card.cta}
                </span>
              </div>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}

function Bar({
  index,
  count,
  progress,
  full,
}: {
  index: number;
  count: number;
  progress: MotionValue<number>;
  full: boolean;
}) {
  const scaleX = useTransform(progress, [index / count, (index + 1) / count], [0, 1], { clamp: true });
  return (
    <span className="ox-card__bar">
      <m.span style={{ scaleX: full ? 1 : scaleX }} />
    </span>
  );
}
