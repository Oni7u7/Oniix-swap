"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Logomark } from "./Logomark";
import { RollText } from "./RollText";

const LINKS = [
  { href: "#redes", label: "Redes" },
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "#seguridad", label: "Seguridad" },
];

/** Header auto-ocultable: se esconde al bajar y vuelve al subir (patrón header-auto-ocultable). */
export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const delta = y - lastY.current;
      setScrolled(y > 24);
      if (Math.abs(delta) > 6) setHidden(delta > 0 && y > 320);
      lastY.current = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header
      className="ox-header"
      data-scrolled={scrolled}
      data-hidden={hidden}
      // Si el foco entra al header (teclado), que no quede oculto
      onFocusCapture={() => setHidden(false)}
    >
      <Link href="/" className="ox-brand" aria-label="Oniix, inicio">
        <Logomark />
        <span>Oniix</span>
      </Link>
      <nav className="ox-nav" aria-label="Principal">
        <ul className="ox-nav__links">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="ox-rollhost">
                <RollText>{l.label}</RollText>
              </a>
            </li>
          ))}
        </ul>
        <Link href="/swap" className="ox-btn ox-btn--small ox-rollhost">
          <RollText>Abrir app</RollText>
          <span className="ox-arrow" aria-hidden="true" />
        </Link>
      </nav>
    </header>
  );
}
