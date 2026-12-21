---
proyecto: oniix-swap-landing
fecha: 2026-12-11
estado_aprobacion: aprobado por el usuario el 2026-12-11
tipo: A + H (híbrido)          # base A landing sobria; de H se toma solo la sección pinned con scrub
skill_de_tipo: sitio-landing-sobria (respaldo de fase 1: patrones.md §18 fila A) + bloques de H
ambicion: 4
fondo_3d: webgl
motor_movimiento: "el intercambio": dos elementos cambian de lugar siguiendo un arco, curva cubic-bezier(.7,0,.2,1)
modos: full / lite / static
stack: medio
---

# DESIGN-BRIEF: Oniix Swap (landing)

## 1. Contexto
- Qué se comunica: Oniix Swap cambia tokens en cinco redes EVM con rutas de Uniswap, y tú firmas todo desde tu wallet.
- Audiencia: usuarios cripto que ya tienen wallet (MetaMask, Rainbow, Coinbase) y hacen swaps en L2; hispanohablantes.
- CTA principal: explorar → "Abrir la app" (lleva a `/swap`).
- Idioma(s) y regiones: es (`lang="es"`), sin regionalismos fuertes.
- Assets disponibles: ninguno de marca (no hay logo, fotos ni video). El nombre "Oniix" se lee como *ónix* y de ahí sale la dirección de arte. Datos reales del repo: 5 redes (`lib/chains.ts`), tokens verificados por red (`lib/tokens.ts`), arquitectura y decisiones de seguridad (`README.md`).
- Restricciones: hosting en Vercel; escritorio y móvil; la app de swap ya existe y no se rediseña aquí.
- Stack existente: Next.js 16.3.0 (App Router), React 19.2.8, Tailwind CSS 4, TypeScript estricto, wagmi 2 + viem + RainbowKit, fuentes Geist y Geist Mono vía `next/font`.
- **Cambio de rutas:** la landing pasa a `/` y la app de swap se mueve a `/swap`. Los `Providers` de wagmi/RainbowKit bajan de `app/layout.tsx` a `app/swap/layout.tsx`, para que la landing no cargue el JS de wallets.

## 2. Design Read
Leo esto como: landing de producto DeFi para usuarios con wallet que necesitan saber si pueden confiar en ella; el lenguaje es editorial oscuro, con mucho contraste tipográfico, sobre una losa de ónix viva hecha en un shader; corre en Next 16 + Motion + WebGL2 a mano.

## 3. Diales (1–10)
- DESIGN_VARIANCE: 6 (grid editorial asimétrico, con titulares que se salen de la columna)
- MOTION_INTENSITY: 6 (la página se mueve de verdad: shader vivo, intercambios, una sección con scrub)
- VISUAL_DENSITY: 4 (aireada; los datos técnicos van en una capa mono pequeña)

## 4. Tipo, ambición y motor de movimiento
- Tipo y receta: híbrido. La base es **A** (landing sobria: grid editorial, tipografía gigante, especificaciones en lista de definiciones, header que se oculta). De **H** se toma solo `seccion-pinned-scrub` para contar el flujo real del swap. Ambición: **4**. No es 3 porque el concepto necesita un canvas decorativo vivo (la losa de ónix) y una sección con scrub. No es 5 porque no hay escena 3D, assets pesados ni sonido.
- Motor de movimiento único, **"el intercambio"**: dos cosas cambian de lugar siguiendo un arco, que es el gesto del swap.
  - Preloader: ninguno. El hero pinta de inmediato con el fondo estático y el shader aparece encima en 600 ms.
  - Scroll: nativo, sin Lenis. El scrub se hace con `useScroll` de Motion sobre el scroll nativo.
  - Reveals: líneas con máscara que suben (`reveal-lineas-splittext`, partido por línea y no por letra).
  - Hover (un solo lenguaje): rueda de texto. La etiqueta sale hacia arriba y su copia entra desde abajo (`hover-texto-rueda`), y la flecha ↗ se intercambia con su gemela.
  - Transición: ninguna. Ir a `/swap` es una navegación normal.
  - Curvas (máx. 4): `--ease-swap: cubic-bezier(.7,0,.2,1)` (intercambios, 900 ms) · `--ease-out: cubic-bezier(.16,1,.3,1)` (reveals, 700–900 ms) · `--ease-hover: cubic-bezier(.4,0,.2,1)` (hover, 350 ms) · `linear` (marquee y shader).
- Dueño del scroll: el navegador (nativo).

## 5. Stack
- Elegido: **medio** · Framework: Next.js 16.3 (ya está en el repo) · Justificación: el proyecto ya es React/Next, así que se mantiene. El 3D no es el concepto, solo un fondo, por eso se usa WebGL2 a mano en un único quad de pantalla completa y no three.js.
- Librerías y versiones: `motion@14.14.0`, fijada a la última 14.x (de hace un mes; la 15.0.x salió esta semana y se evita). Nada de GSAP, Lenis ni three.
- React: la API de Motion sigue la skill `motion`; los tokens van como variables CSS en `app/globals.css` (Tailwind 4 `@theme`).
- CMS / datos: ninguno. Las redes y tokens se leen de `lib/chains.ts` y `lib/tokens.ts`, que son la fuente real. Hosting: Vercel.

## 6. Modos de degradación
- **full**: shader de ónix animado a 60 fps, DPR ≤ 2, 5 octavas de ruido, reacciona al puntero.
- **lite** (`pointer: coarse`, o FPS medido < 40 durante 2 s): DPR 1, 3 octavas, 30 fps, sin reacción al puntero.
- **static** (sin WebGL2, `navigator.connection.saveData` o fallo al compilar): sin canvas. Queda un fondo CSS de bandas (gradientes) con la misma paleta.
- **movimiento reducido** (`prefers-reduced-motion` o el toggle del footer): el shader pinta un único fotograma quieto, el titular se queda en el primer par, el marquee se detiene y la sección de pasos deja de fijarse (los 4 pasos quedan visibles). *Ajuste durante la construcción: un fotograma quieto del shader se ve mejor que el fondo CSS y no tiene movimiento.*
- El canvas solo corre si el hero está a la vista (IntersectionObserver) y se pausa con `visibilitychange`.
- El copy y la navegación están siempre en el DOM; el canvas es `aria-hidden` y decorativo.

## 7. Dirección de arte
- Principio: **"ónix: una piedra en capas convertida en mercado"**. El ónix se forma en bandas paralelas, y la liquidez de Oniix vive en cinco redes apiladas, así que cada red es un estrato.
- Material del dominio: el ónix pulido (negro con vetas claras) y el **sardónix**, su variante con una veta de cornalina. Esa veta es el acento.
- Constante geométrica: **el estrato**, bandas horizontales con filetes de 1 px, agrupadas de **5 en 5** (5 redes). Aparece en: el fondo static, la sección de redes (5 bandas), el separador de secciones, el wordmark gigante del footer cortado en bandas y el indicador de pasos.
- Arquetipo de partida: "Oscuro neutro" (Homunculus), desviado hacia blanco hueso cálido con un solo acento de cornalina.
- Paleta (validada con `contraste.mjs`):
  | rol | hex | uso | contraste con bg |
  |---|---|---|---|
  | bg | `#0A0A0B` | fondo (ónix) | — |
  | fg | `#EEEAE2` | texto y display (veta hueso) | 16.49:1 |
  | muted | `#9B978F` | texto secundario, etiquetas mono | 6.80:1 (6.32:1 sobre surface) |
  | surface | `#141416` | tarjetas, banda activa | fg sobre surface 15.33:1 |
  | line | `rgba(238,234,226,.12)` | filetes de estrato (decorativo) | no aplica: decorativo |
  | accent | `#FF6A3D` | veta de cornalina: CTA, punto activo, 1 palabra (<5 % del área) | 6.96:1 |
  | on-accent | `#0A0A0B` | texto sobre el CTA | 6.96:1 |
- Fuentes (dos familias, ya cargadas en el repo con `next/font`, sin peso extra): **Geist** para display y texto (display a 500 con tracking −0.045em, texto a 400) y **Geist Mono** para la capa de sistema (chainIds, direcciones, pasos, etiquetas en MAYÚSCULAS ≤ 3 palabras). Cubren acentos, ñ y ¿¡.
- Textura: grano CSS fino (SVG `feTurbulence` estático, opacidad .06, capa fija) más el propio shader. Tema: único oscuro.
- Voz y tono: **calmado y técnico, sin hype**. Frases cortas y verificables; nada de "revolucionario" ni "el futuro de las finanzas". Persona: **tú**. Titulares de 2–7 palabras, en sentence case.
- **Honestidad**: sin métricas inventadas (ni TVL, ni volumen, ni usuarios, ni "audited"). Solo se afirma lo que el repo demuestra. El aviso de mainnet con dinero real va visible.

## 8. Bloques elegidos
| Bloque | Patrones (IDs) | Parámetros clave | Fuente |
|---|---|---|---|
| tokens-diseno | `grid-editorial-columnas`, `sistema-unidad-pantalla-fluida` | 12 columnas en escritorio, 4 en móvil; display `clamp(3.5rem, 11vw, 12rem)` | Kokuyo, Locomotive / patrones §10–§11 |
| scroll | `scroll-nativo-en-movil`, `seccion-pinned-scrub` | nativo; sección pinned de 400 vh con 4 pasos | Oryzo §16 |
| texto-y-reveals | `tipografia-display-gigante`, `reveal-lineas-splittext` | líneas con máscara, 80 ms entre líneas, `--ease-out` | Locomotive, Junni |
| hover-y-cursor | `hover-texto-rueda` | solo con `(hover:hover) and (pointer:fine)`, 350 ms; `:focus-visible` con anillo de acento | Utsubo, Oryzo |
| preloader-e-intro | no aplica: el hero pinta sin esperar | — | — |
| transiciones-pagina | no aplica: una sola página | — | — |
| webgl-base / webgl-look | `shader-gradiente-noise` (bandas por domain warping), `degradacion-por-gpu`, `shader-grano` | WebGL2, 1 quad, sin librería, DPR tope 2/1 | patrones §13.2 |
| componentes-ui | `header-auto-ocultable`, `specs-dl-sin-tabla`, `marquee-infinito`, `footer-tipografia-gigante` | marquee de pares reales de `lib/tokens.ts`; especificaciones en `<dl>` | Google Caps, Kokuyo, Locomotive |
| sonido | no aplica: una landing financiera no necesita audio | — | — |
| calidad-a11y-rendimiento | `toggle-movimiento-reducido`, `degradacion-por-gpu` | respeta `prefers-reduced-motion` desde el día 1, más un botón "Movimiento: sí/no" en el footer | Kokuyo |

**Secciones (en orden):**
1. Header: wordmark "Oniix", enlaces (Cómo funciona · Redes · Seguridad) y CTA "Abrir app ↗".
2. Hero: losa de ónix (shader). Titular: "Cambia *ETH* por *USDC*." Los dos tokens se intercambian en arco y rotan por pares reales. Bajada: "Rutas de Uniswap en cinco redes. Tú firmas, nosotros no tocamos tus llaves." CTA más secundario, y una franja mono con `TRADING API · NO CUSTODIAL · 5 REDES`.
3. Marquee de pares reales por red.
4. **Cinco estratos** (Redes): 5 bandas a todo el ancho con Ethereum, Base, Optimism, Polygon y Arbitrum One. Cada una lleva nombre gigante, chainId, token nativo y explorador. Al pasar el cursor, la banda se abre y muestra sus tokens verificados.
5. **Del precio a la confirmación** (pinned + scrub, 4 pasos reales del flujo): Cotiza → Aprueba → Firma → Confirmado. Al lado, una tarjeta de swap ilustrativa (marcada "Ilustración") que avanza con el scroll.
6. **Lo que no hacemos** (Seguridad, en `<dl>`): el backend nunca ve tus llaves · la API key de Uniswap vive solo en el servidor · inputs validados y rate limit · rutas gasless bloqueadas en el MVP · direcciones de token verificadas una por una · aviso de slippage ≥ 5 %.
7. **Aviso honesto**: "Corre en mainnet, con dinero real." Recomienda una wallet dedicada y un primer swap de centavos.
8. CTA final y footer con el wordmark gigante cortado en 5 estratos, más el toggle de movimiento.

## 9. Lo que se deja fuera (y por qué)
- three.js / R3F: un quad con un fragment shader basta, y three costaría unos 150 KB sin aportar nada.
- Lenis / scroll suave: un segundo dueño del scroll no aporta a una landing de producto, y la receta A lo deja fuera.
- Cursor custom: la receta A lo deja fuera y estorba en una herramienta financiera.
- Preloader y transición de página: no hay nada pesado que esperar.
- Sonido: no aplica.
- Métricas, logos de partners o testimonios: no existen datos reales, y no se inventan.
- Rediseño de la app `/swap`: fuera de alcance; se mueve de ruta sin cambiarla.
- Fuera de alcance de esta familia: formularios complejos, checkout y dashboards.

## 10. Presupuesto [S] (recomendación, sin validar con proyectos reales)
- Peso home ≤ 1 MB (sin imágenes ni video) · Requests ≤ 30 · JS de la landing ≤ 150 KB gzip, sin wagmi ni RainbowKit (Motion con `LazyMotion` + `domAnimation`) · CSS ≤ 35 KB · Fuentes: 2 familias ya cargadas (Geist variable y Geist Mono), ≤ 120 KB · Video: no aplica · LCP ≤ 2.5 s en 4G simulado (no medido).
- WebGL: DPR tope 2 en escritorio y 1 en lite · 60 fps full / 30 fps lite · peso diferido 0 MB (shader procedural, sin texturas).

**Medición real (2026-12-11, `next build` + `next start`, auditoría `auditar-navegador.mjs`):** 607 KB y 28 requests en la home (los 5 anchos), 0 errores de consola, 0 código de wallet en la landing. JS: 232 KB gzip en total, de los cuales unos 165 KB son la base de Next 16 + React 19 (compartida con `/swap`) y 63 KB son la landing con Motion. El tope [S] de 150 KB no contaba con la base del framework; la parte propia sí entra. LCP y Core Web Vitals: no medidos.

## 11. Riesgos conocidos
- El cambio de `/` a `/swap` rompe enlaces guardados → no hay usuarios públicos todavía; si hiciera falta, se añade un redirect.
- Shader en móviles de gama baja → modo lite automático por `pointer: coarse` y medición de FPS, más static con reduced-motion o saveData.
- La sección pinned en móvil (barra de direcciones que cambia el alto) → usar `svh` y no `vh`, y probar con touch.
- La tarjeta ilustrativa podría confundirse con un swap real → etiqueta visible "Ilustración", sin inputs editables y sin montos que parezcan una cotización real.
- Next 16.3 tiene cambios de API → leer `node_modules/next/dist/docs/` antes de tocar layouts y rutas.
- Motion 14 es una API nueva para el repo → seguir la skill `motion` y verificar los imports en `node_modules/motion`.
- Presupuestos y umbrales **[S]**: son criterio de la síntesis y no están medidos.

## 12. Referencias de inspiración y principio tomado
| Referencia | Principio que se toma | Qué NO se toma | Análisis |
|---|---|---|---|
| Oryzo | Contar el producto como una ficha técnica seria, y el flujo con una sección pinned y scrub | corcho, naranja `#DC5000`, parodia, keynote 3D | /home/onii-diego/skills-onii/analisis/02-producto-marca-campana/oryzo.md |
| Kokuyo | La marca vive en un detalle geométrico repetido (aquí, el estrato de 5) | chaflán de 54°, stop-motion de papel, chips de color | /home/onii-diego/skills-onii/analisis/02-producto-marca-campana/kokuyo.md |
| Utsubo | UI casi invisible sobre un fondo vivo, con microcopy en mayúsculas pequeñas | guepardo 3D, crema sobre azul noche, ámbar | /home/onii-diego/skills-onii/analisis/01-estudios-agencias/utsubo.md |
| Locomotive | Grid estricto y tipografía gigante en el footer | serif condensada con pictogramas, color por página | /home/onii-diego/skills-onii/analisis/01-estudios-agencias/locomotive.md |

## 13. Aprobación y siguiente paso
- Ambición 4: este brief necesita la aprobación del usuario antes de escribir código del sitio.
- Orden de ejecución: bloque-stack-y-arranque (mover la app a `/swap`, instalar `motion@14.14.0`) → bloque-tokens-diseno (tokens en `globals.css`) → bloques de la landing (respaldo de fase 1) → bloque-calidad-a11y-rendimiento (capturas en 360/768/1024/1440/1920, reduced-motion, contraste).
