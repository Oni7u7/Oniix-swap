import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { CHAIN_METADATA, SUPPORTED_CHAIN_IDS } from "@/lib/chains";
import { TOKENS_BY_CHAIN } from "@/lib/tokens";
import { FlowScrub, type FlowStep } from "@/components/landing/FlowScrub";
import { Header } from "@/components/landing/Header";
import { HeroSwap } from "@/components/landing/HeroSwap";
import { Logomark } from "@/components/landing/Logomark";
import { MOTION_PREF_SCRIPT, MotionPrefProvider } from "@/components/landing/MotionPref";
import { MotionToggle } from "@/components/landing/MotionToggle";
import { OnyxCanvas } from "@/components/landing/OnyxCanvas";
import { Reveal } from "@/components/landing/Reveal";
import { RollText } from "@/components/landing/RollText";
import { Wordmark } from "@/components/landing/Wordmark";
import "./landing.css";

export const metadata: Metadata = {
  title: "Oniix Swap · Cambia tokens en cinco redes",
  description:
    "Swaps con rutas de Uniswap en Ethereum, Base, Optimism, Polygon y Arbitrum. Tú firmas desde tu wallet; el servidor nunca ve tus llaves.",
  openGraph: {
    title: "Oniix Swap",
    description: "Cambia tokens en cinco redes con rutas de Uniswap. No custodial.",
    type: "website",
    locale: "es",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  colorScheme: "dark",
};

/* ---------- Datos reales (lib/chains.ts, lib/tokens.ts) ---------- */

const chains = SUPPORTED_CHAIN_IDS.map((id) => {
  const meta = CHAIN_METADATA[id];
  return {
    id,
    name: meta.name,
    native: meta.nativeSymbol,
    explorerName: meta.explorerName,
    explorerUrl: meta.explorerBaseUrl,
    tokens: TOKENS_BY_CHAIN[id].map((t) => ({ symbol: t.symbol, native: t.isNative })),
  };
});

/** Solo pares que existen de verdad en alguna red soportada. */
const CANDIDATE_PAIRS: [string, string][] = [
  ["ETH", "USDC"],
  ["USDC", "DAI"],
  ["WBTC", "ETH"],
  ["POL", "USDC"],
  ["cbBTC", "WETH"],
  ["DAI", "WBTC"],
];
const HERO_PAIRS = CANDIDATE_PAIRS.filter(([a, b]) =>
  chains.some((c) => c.tokens.some((t) => t.symbol === a) && c.tokens.some((t) => t.symbol === b))
);

const MARQUEE = chains.flatMap((c) => {
  const syms = c.tokens.map((t) => t.symbol);
  return [
    { pair: `${syms[0]} ⇄ ${syms[2]}`, chain: c.name },
    { pair: `${syms[2]} ⇄ ${syms[3]}`, chain: c.name },
    { pair: `${syms[4]} ⇄ ${syms[0]}`, chain: c.name },
  ];
});

const STEPS: FlowStep[] = [
  {
    title: "Cotiza",
    body: "Eliges red, tokens y monto. La Trading API de Uniswap devuelve la ruta, el mínimo a recibir y el gas estimado. Es solo lectura: no cuesta nada.",
  },
  {
    title: "Aprueba",
    body: "Si tu token todavía no tiene permiso de gasto, lo apruebas una vez. Si ya lo tiene, o pagas con el token nativo, este paso se salta.",
  },
  {
    title: "Firma",
    body: "Volvemos a cotizar con precio fresco y firmas en tu wallet: el permit, si la ruta lo pide, y el swap. Nada sale sin tu firma.",
  },
  {
    title: "Confirma",
    body: "Esperamos el recibo on-chain y te damos el hash con el enlace al explorador de esa red.",
  },
];

const SPECS = [
  {
    label: "Llaves",
    title: "No las vemos.",
    text: "Cada firma ocurre en tu wallet. El servidor cotiza y arma la transacción; nunca recibe ni guarda una llave privada.",
  },
  {
    label: "API key",
    title: "Solo en el servidor.",
    text: "La clave de Uniswap vive en los Route Handlers y nunca viaja a tu navegador.",
  },
  {
    label: "Entradas",
    title: "Validadas antes de salir.",
    text: "Direcciones, red y montos se revisan antes de llegar a Uniswap, con un límite de peticiones por IP.",
  },
  {
    label: "Rutas gasless",
    title: "Bloqueadas, y te lo decimos.",
    text: "Si la mejor ruta es UniswapX, el MVP no la ejecuta y te avisa. Preferimos menos cobertura a un flujo sin probar.",
  },
  {
    label: "Tokens",
    title: "Verificados uno por uno.",
    text: "Cada dirección de contrato se comprobó contra su fuente oficial, red por red. Nada copiado de memoria.",
  },
  {
    label: "Slippage",
    title: "Lo eliges tú.",
    text: "Desde 5 % te avisamos: más tolerancia es más exposición a ataques sandwich.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Oniix Swap",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  inLanguage: "es",
  description:
    "Swaps de tokens con rutas de la Trading API de Uniswap en Ethereum, Base, Optimism, Polygon y Arbitrum. No custodial.",
};

export default function Home() {
  return (
    <MotionPrefProvider>
      {/* Fija data-motion en <html> antes de pintar (sin parpadeo de animaciones) */}
      <script dangerouslySetInnerHTML={{ __html: MOTION_PREF_SCRIPT }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }}
      />
      <div className="ox">
        <a href="#contenido" className="ox-skip">
          Saltar al contenido
        </a>
        <Header />

        <main id="contenido">
          {/* ---------- Hero ---------- */}
          <section className="ox-hero ox-wrap" aria-labelledby="hero-title">
            <OnyxCanvas />
            <div className="ox-hero__meta">
              <p className="ox-label">
                <b>Oniix Swap</b> · v0.1 · mainnet
              </p>
              <p className="ox-label">Rutas: Uniswap Trading API</p>
            </div>

            <div className="ox-hero__body">
              <h1 id="hero-title" className="ox-hero__title">
                <span className="ox-sr">Oniix Swap: cambia tokens en cinco redes con rutas de Uniswap.</span>
                <HeroSwap pairs={HERO_PAIRS} delay={0.1} />
              </h1>

              <div className="ox-grid ox-hero__foot">
                <p className="ox-lead ox-hero__lead">
                  Rutas de Uniswap en Ethereum, Base, Optimism, Polygon y Arbitrum. Tú firmas desde tu wallet; el
                  servidor nunca ve tus llaves.
                </p>
                <div className="ox-hero__ctas">
                  <a href="#como-funciona" className="ox-btn ox-btn--ghost ox-rollhost">
                    <RollText>Cómo funciona</RollText>
                    <span className="ox-arrow ox-arrow--down" aria-hidden="true" />
                  </a>
                  <Link href="/swap" className="ox-btn ox-rollhost">
                    <RollText>Abrir la app</RollText>
                    <span className="ox-arrow" aria-hidden="true" />
                  </Link>
                </div>
                <ul className="ox-facts">
                  <li className="ox-label">
                    <b>5</b> redes mainnet
                  </li>
                  <li className="ox-label">
                    <b>{chains.reduce((n, c) => n + c.tokens.length, 0)}</b> tokens verificados
                  </li>
                  <li className="ox-label">
                    <b>0</b> llaves en el servidor
                  </li>
                  <li className="ox-label">
                    Rutas de <b>Uniswap</b>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* ---------- Marquee de pares ---------- */}
          <div className="ox-marquee" aria-label="Algunos pares disponibles">
            <div className="ox-marquee__track">
              {[0, 1].map((copy) => (
                <ul key={copy} className="ox-marquee__group" aria-hidden={copy === 1 || undefined}>
                  {MARQUEE.map((it, i) => (
                    <li key={i} className="ox-marquee__item">
                      <span className="ox-marquee__pair">{it.pair}</span>
                      <span className="ox-label">{it.chain}</span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>

          {/* ---------- Cinco estratos ---------- */}
          <section id="redes" className="ox-section ox-wrap" aria-labelledby="redes-title">
            <div className="ox-grid ox-sechead">
              <p className="ox-label ox-sechead__label">01 · Redes</p>
              <Reveal id="redes-title" className="ox-h2 ox-sechead__title" lines={["Cinco redes,", "un mismo gesto."]} />
              <p className="ox-sechead__aside">
                Cada red es un estrato con sus propios contratos. Eliges la red en la app y Oniix usa los tokens
                verificados de esa capa.
              </p>
            </div>

            <ul className="ox-strata">
              {chains.map((c, i) => (
                <li key={c.id} className="ox-stratum ox-rollhost">
                  <div className="ox-grid ox-stratum__row">
                    <span className="ox-label ox-stratum__idx">0{i + 1}</span>
                    <h3 className="ox-stratum__name">
                      <RollText>{c.name}</RollText>
                    </h3>
                    <div className="ox-stratum__meta">
                      <span className="ox-label">
                        Chain ID <b>{c.id}</b>
                      </span>
                      <span className="ox-label">
                        Gas en <b>{c.native}</b>
                      </span>
                    </div>
                  </div>
                  <div className="ox-stratum__panel">
                    <div>
                      <div className="ox-grid ox-stratum__tokens">
                        <ul className="ox-stratum__chips" aria-label={`Tokens en ${c.name}`}>
                          {c.tokens.map((t) => (
                            <li key={t.symbol} className={`ox-chip${t.native ? " ox-chip--native" : ""}`}>
                              {t.symbol}
                            </li>
                          ))}
                        </ul>
                        <a
                          className="ox-stratum__explorer"
                          href={c.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {c.explorerName}
                          <span className="ox-arrow" aria-hidden="true" />
                          <span className="ox-sr">(se abre en otra pestaña)</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="ox-label ox-strata__note">
              Borde de color = token nativo de la red. Solana queda para una fase 2.
            </p>
          </section>

          {/* ---------- Del precio a la confirmación ---------- */}
          <FlowScrub steps={STEPS} label="02 · Cómo funciona" />

          {/* ---------- Seguridad ---------- */}
          <section id="seguridad" className="ox-section ox-wrap" aria-labelledby="seg-title">
            <div className="ox-grid ox-sechead">
              <p className="ox-label ox-sechead__label">03 · Seguridad</p>
              <Reveal id="seg-title" className="ox-h2 ox-sechead__title" lines={["Sin letra chica."]} />
              <p className="ox-sechead__aside">
                Lo que hace el código hoy, tal como está en el repositorio. Sin auditorías que no existen ni cifras
                inventadas.
              </p>
            </div>
            <dl className="ox-grid ox-specs">
              {SPECS.map((s) => (
                <div key={s.label} className="ox-spec">
                  <dt className="ox-label">{s.label}</dt>
                  <dd>
                    <span className="ox-spec__title">{s.title}</span>
                    <span className="ox-spec__text">{s.text}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* ---------- Aviso honesto ---------- */}
          <section className="ox-warn ox-section ox-wrap" aria-labelledby="warn-title">
            <div className="ox-grid ox-sechead">
              <p className="ox-label ox-sechead__label">Antes de empezar</p>
              <Reveal
                id="warn-title"
                className="ox-h2 ox-sechead__title"
                lines={["Corre en mainnet,", "con dinero real."]}
              />
            </div>
            <div className="ox-grid">
              <ol className="ox-warn__list">
                <li>
                  <strong>Usa una wallet dedicada.</strong>
                  <p>Con fondos limitados, no tu wallet principal, la primera vez que pruebes la app.</p>
                </li>
                <li>
                  <strong>Cotiza primero.</strong>
                  <p>Cambia de red, de tokens y de monto. Revisa precio, mínimo y gas: cotizar es gratis.</p>
                </li>
                <li>
                  <strong>Empieza con centavos.</strong>
                  <p>Tu primer swap real, con el monto más pequeño posible, para ver el flujo de punta a punta.</p>
                </li>
              </ol>
            </div>
          </section>

          {/* ---------- Cierre ---------- */}
          <section className="ox-section ox-wrap" aria-labelledby="final-title">
            <div className="ox-grid ox-final">
              <Reveal id="final-title" className="ox-h2" lines={["Tu wallet.", "Cinco redes.", "Una ruta."]} />
              <Link href="/swap" className="ox-btn ox-rollhost ox-final__cta">
                <RollText>Abrir Oniix Swap</RollText>
                <span className="ox-arrow" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </main>

        <footer className="ox-footer ox-wrap">
          <div className="ox-grid ox-footer__cols">
            <div className="ox-footer__col">
              <Link href="/" className="ox-brand" aria-label="Oniix, inicio">
                <Logomark />
                <span>Oniix</span>
              </Link>
            </div>
            <nav className="ox-footer__col" aria-label="Pie de página">
              <p className="ox-label">Sitio</p>
              <ul>
                <li>
                  <Link href="/swap" className="ox-rollhost">
                    <RollText>Abrir la app</RollText>
                  </Link>
                </li>
                <li>
                  <a href="#redes" className="ox-rollhost">
                    <RollText>Redes</RollText>
                  </a>
                </li>
                <li>
                  <a href="#seguridad" className="ox-rollhost">
                    <RollText>Seguridad</RollText>
                  </a>
                </li>
                <li>
                  <a
                    href="https://docs.uniswap.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ox-rollhost"
                  >
                    <RollText>Docs de Uniswap</RollText>
                    <span className="ox-arrow" aria-hidden="true" />
                    <span className="ox-sr">(se abre en otra pestaña)</span>
                  </a>
                </li>
              </ul>
            </nav>
            <div className="ox-footer__col">
              <p className="ox-label">Preferencias</p>
              <ul>
                <li>
                  <MotionToggle />
                </li>
              </ul>
            </div>
            <p className="ox-footer__legal">
              Oniix Swap es un MVP independiente que usa la Trading API de Uniswap; no está afiliado a Uniswap Labs.
              No es asesoría financiera: cada swap es tu decisión y tu riesgo.
            </p>
          </div>
          <Wordmark />
        </footer>
        <div className="ox-grain" aria-hidden="true" />
      </div>
    </MotionPrefProvider>
  );
}
