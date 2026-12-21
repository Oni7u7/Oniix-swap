# Oniix Swap

MVP de swaps de tokens vía la [Trading API de Uniswap](https://docs.uniswap.org/), sobre **5 redes EVM mainnet**: Ethereum, Base, Optimism, Polygon y Arbitrum One.

⚠️ **Esto corre en mainnet, con dinero real.** Lee la sección [Primer swap seguro](#primer-swap-seguro-antes-de-usar-montos-grandes) antes de probar.

## Stack

- Next.js 16 (App Router) + TypeScript strict
- wagmi v2 + viem + RainbowKit (wallet, red, firma)
- TanStack Query (via wagmi)
- Tailwind CSS
- lightweight-charts (gráfico de precios)
- Vitest (tests de `lib/format.ts`)

## Arquitectura

```
Cliente (browser)
  └─ SwapCard → useDebouncedQuote / useSwap
        │            │
        │            └─ firma con la wallet del usuario (wagmi/viem) — el backend
        │               NUNCA ve ni maneja private keys.
        ▼
  /api/quote, /api/check-approval, /api/swap   (Route Handlers, server-only)
        │
        └─ agregan x-api-key y proxean a
           https://trade-api.gateway.uniswap.org/v1
```

- **`UNISWAP_API_KEY`** vive solo en el servidor (Route Handlers). Nunca se expone al cliente.
- **RPCs** (`NEXT_PUBLIC_RPC_URL_*`) sí viajan al cliente a propósito — wagmi/RainbowKit las necesitan en el browser. Se protegen restringiéndolas por dominio en el proveedor (Alchemy/Infura), no ocultándolas.
- Los tres endpoints backend (`/api/quote`, `/api/check-approval`, `/api/swap`) validan estrictamente cada input (direcciones, chainId soportado, montos) antes de reenviar nada a Uniswap, y aplican un rate limit ligero en memoria por IP para proteger la cuota de la API key. El status y el mensaje de error de la Trading API se devuelven tal cual al cliente (no se aplastan en un 500 genérico).

### Decisión: bloquear rutas gasless (UniswapX) en el MVP

La Trading API puede devolver rutas `CLASSIC` (gasful: el usuario firma y transmite la tx) o UniswapX `DUTCH_V2/V3/PRIORITY` (gasless: se firma una orden y la ejecuta un filler off-chain). La skill `swap-integration` documenta en detalle el flujo `/swap` para ambos casos, pero **no** documenta un endpoint separado de sumisión de orden — todo pasa por `/swap`, diferenciando solo si se envía o no `permitData`.

La skill también documenta `routingPreference: "CLASSIC"` como valor válido para forzar solo rutas gasful — **probado en vivo contra la API real, ese valor no existe**: devuelve `400 RequestValidationError` (`"routingPreference" must be one of [BEST_PRICE, FASTEST]`). Así que en vez de intentar forzarlo por request, el MVP deja que `/quote` use su comportamiento por defecto y bloquea el botón de swap en el cliente si la ruta que vuelve es UniswapX (`isGaslessRoute` en `components/SwapCard.tsx`), mostrando un aviso en vez de ejecutar un flujo con menos cobertura de pruebas. UniswapX V2 solo aparece en Ethereum/Arbitrum/Base/Unichain, así que en Optimism y Polygon esto nunca debería activarse. Ojo con Ethereum: según la skill, `BEST_PRICE` en mainnet suele devolver UniswapX, así que ahí el aviso puede aparecer más seguido que en las L2. `lib/uniswap-client.ts` ya maneja correctamente `permitData`/`signature` para ambos tipos de routing si en el futuro se quiere habilitar UniswapX de verdad.

## Setup

```bash
npm install
cp .env.example .env.local   # ya existe, solo edítalo
```

Completa `.env.local`:

| Variable | Dónde conseguirla | Secreta |
|---|---|---|
| `UNISWAP_API_KEY` | https://developers.uniswap.org/ | Sí — solo backend |
| `NEXT_PUBLIC_WC_PROJECT_ID` | https://cloud.walletconnect.com | No |
| `NEXT_PUBLIC_RPC_URL_ETHEREUM/BASE/OPTIMISM/POLYGON/ARBITRUM` | Alchemy/Infura (una app por red, mainnet) | No, pero restringe por dominio |
| `ALCHEMY_API_KEY` | Alchemy (puede ser la misma app que las RPC_URL_* si tiene Prices API habilitada) | Sí — solo backend |
| `ALCHEMY_ALLOWED_ORIGIN` | El mismo Origin que agregaste al allowlist de esa app en Alchemy | No, pero debe coincidir exacto con el allowlist |

### Allowlist de la Alchemy Prices API (gráfico de precios)

La Prices API de Alchemy (`/app/api/price-history`, `/app/api/price-current`) exige un header `Origin` que esté en el allowlist configurado para esa API key en el dashboard de Alchemy — **incluso en llamadas servidor-a-servidor**, sin navegador de por medio. Sin esto responde `"Unspecified origin not on whitelist."` (verificado en vivo). El backend manda `ALCHEMY_ALLOWED_ORIGIN` como header `Origin` a mano en cada request (ver `lib/alchemy-prices-client.ts`) — configúralo en Alchemy (Security → Allowlist, para la app cuya key uses en `ALCHEMY_API_KEY`) y ponlo aquí exactamente igual (`http://localhost:3000` en dev, tu dominio real en producción).

Si dejas las `NEXT_PUBLIC_RPC_URL_*` vacías en desarrollo, la app cae automáticamente al RPC público de `viem/chains` (la consola del navegador te avisa con un warning si esto pasa).

⚠️ **El RPC público solo alcanza para probar `/quote`** (solo lectura). Para probar approvals y swaps de verdad, configura las 5 `NEXT_PUBLIC_RPC_URL_*` con RPCs reales (Alchemy/Infura) **antes** de tocar el flujo de escritura — el RPC público es lento devolviendo `transaction receipts`, y `waitForTransactionReceipt` puede agotar su timeout aunque la transacción ya haya confirmado on-chain (verías el error de timeout en la UI mientras Etherscan/Basescan/etc. ya muestra la tx como exitosa). La app reintenta el receipt con backoff si esto pasa (ver `lib/hooks/useSwap.ts`), pero un RPC real evita el problema de raíz y hace todo el flujo más rápido.

## Correr en dev

```bash
npm run dev
```

Abre http://localhost:3000, conecta tu wallet y elige una red soportada.

Otros comandos:

```bash
npm run build   # build de producción
npm run lint    # eslint
npx vitest run  # tests de lib/format.ts (conversión de decimales)
npx tsc --noEmit  # typecheck
```

## Primer swap seguro (antes de usar montos grandes)

1. **Usa una wallet dedicada con fondos limitados** para probar esta app por primera vez — no tu wallet principal.
2. Prueba `/quote` a fondo primero: es de solo lectura y gratis. Cambia de red, cambia de tokens, cambia el monto, y revisa que el precio, el mínimo a recibir y el gas estimado tengan sentido en cada una de las 5 redes. En Ethereum el gas suele costar más que en las L2 y sube mucho en momentos de congestión: revisa el gas estimado en USD antes de swaps chicos.
3. Cuando hagas el primer swap real, usa el **monto más pequeño posible** (ej. unos centavos de USDC) para verificar que todo el flujo —approval si aplica, firma del permit, transacción, confirmación— funciona de punta a punta antes de mover montos mayores.
4. Verifica el hash de la transacción en el explorador correcto de la red (el link en pantalla ya apunta a Etherscan/Basescan/Optimistic Etherscan/Polygonscan/Arbiscan según corresponda).
5. Sube el slippage con cuidado: valores altos (⩾5%, marcado en la UI) te protegen menos de sandwich attacks.

## Despliegue

Pensado para Vercel. Configura las mismas variables de entorno en el dashboard del proyecto (Project Settings → Environment Variables) — no subas `.env.local`.

## Fase 2 (fuera de alcance de este MVP)

Solana no está implementado: es non-EVM y usaría Jupiter (Ultra API) + un wallet adapter de Solana en vez de wagmi/viem/Trading API. Hay un `TODO` en `lib/chains.ts` marcando dónde encajaría.

## Nota sobre dependencias

`npm audit` reporta vulnerabilidades moderadas/altas en paquetes transitivos de WalletConnect/Reown que trae `@rainbow-me/rainbowkit` (conector WalletConnect). Son problemas conocidos del lado del ecosistema de wallets, no de este código; no se pueden resolver sin romper la compatibilidad con RainbowKit. Revisa `npm audit` periódicamente y actualiza `@rainbow-me/rainbowkit` cuando publiquen un fix.

### Workaround: build roto por `@x402/*` sin instalar

El conector "Base Account" que trae `@wagmi/connectors` (incluido por defecto en `getDefaultConfig` de RainbowKit) arrastra `@coinbase/cdp-sdk`, que a su vez referencia varios paquetes `@x402/*` (soporte de pagos x402 sobre Solana) que no están instalados como dependencias — ni falta que hace, esta app no los usa. Sin el workaround, `next dev`/`next build` fallan con `Module not found: Can't resolve '@x402/...'`.

Se resuelve con un alias de Turbopack en `next.config.ts` (`turbopack.resolveAlias`) que redirige esos specifiers a `lib/stubs/x402-core-client-stub.ts`, un módulo con exports dummy que nunca se ejecutan de verdad (el código real de cdp-sdk que los usa solo corre si intentas firmar un pago x402, cosa que esta app no hace). Si en algún momento actualizas `@rainbow-me/rainbowkit`/`@wagmi/connectors` y el error reaparece con un specifier `@x402/*` distinto, agrégalo al mismo alias.

## FIX_NOTES

Rediseño de `/swap` según el mockup aprobado ("Oniix Swap · rediseño de la app"). Qué se arregló y por qué:

- **Un selector de token propio en vez del `<select>`** (`components/swap/TokenPicker.tsx`): diálogo con búsqueda y saldos en escritorio, hoja inferior en teléfonos. El `<select>` no mostraba saldos ni se podía buscar.
- **Header propio con red y wallet** (`SwapHeader.tsx`): logo que vuelve a la landing, red siempre visible y menú de las 5 redes sin wallet (RainbowKit solo abre su modal de redes con una wallet conectada). El botón de red se deshabilita durante un swap.
- **Red correcta con una wallet en una red no soportada**: `useChainId()` de wagmi nunca reporta una red fuera de la config, así que el panel podía cotizar en Ethereum con la wallet en otra red. Ahora la red sale de `useAccount()` y el panel pide "Cambiar a una red soportada".
- **Pasos reales del swap** (`lib/hooks/useSwap.ts`, `Stepper.tsx`): Aprobar → Firmar → Confirmar con enlaces al explorador. "Preparando el swap…" mientras responde `/api/swap` y "Firma el swap en tu wallet." solo cuando la wallet pide la firma. Si la wallet cambia de red antes de «Confirmar», el swap se corta antes del paso siguiente; durante «Confirmar» se sigue consultando la red original.
- **Errores en español sin texto crudo de las APIs** (`lib/swap-copy.ts`): cada caso (404 sin ruta, 429, 5xx, sin conexión, firma cancelada, revert, timeout del receipt) tiene su frase y el código HTTP queda visible. El timeout del swap ya no dice que reintentar es seguro: pide revisar el explorador primero (reintentar un swap ya confirmado lo haría dos veces).
- **Rutas PRIORITY de UniswapX**: traen `outputs[0].amount` y no `startAmount`; `getQuoteOutputAmount` las lee bien (antes lanzaba).
- **El botón ocupado no pierde el foco** (`aria-disabled` en vez de `disabled`), los clics durante el swap no hacen nada y al confirmar el foco pasa a "Ver swap en {explorador}".
- **La cotización no se refresca durante el swap** (ni al volver el foco de la wallet) y nunca se muestra la cotización de un monto anterior mientras corre el debounce.
- **Saldos**: se refrescan al confirmar un swap; "Saldo insuficiente de ETH" bloquea el botón; "Máx" deja una reserva para el gas en el token nativo.
- **Montos**: la coma se acepta y pasa a punto (el teclado decimal de iOS en muchas regiones solo ofrece ","); los montos se achican para caber sin cortar decimales.
- **Formato es-419 único** (`lib/format.ts`, con pruebas): "US$1,706.29", "0.5 %", "−1.07 %", 4 cifras significativas en ETH, el mínimo a recibir y los saldos se truncan.
- **Gráfico**: muestra el token que no es stable (antes graficaba USDC, una línea plana), en hora local, sin el azul/verde/rojo de antes y con la atribución de TradingView en el footer.
- **Accesibilidad**: una sola h1, skip link, regiones `aria-live` siempre montadas, áreas táctiles de 44 px (las pestañas del gráfico medían 31×24), foco visible en todo y movimiento reducido respetado.

### Revisión adversarial (5 dimensiones, cada hallazgo verificado por otro agente)

De 46 hallazgos, 37 se confirmaron y se corrigieron; 9 se descartaron por ya estar resueltos o no aplicar. Lo más importante:

- **El error del swap ya no se borra solo**: si la wallet cambiaba de red a mitad del swap, el aviso desaparecía en el mismo cuadro en que aparecía. Ahora el panel se queda en la red del swap mientras el error está en pantalla.
- **La cuenta que firma queda fija**: si cambias de cuenta o te desconectas a mitad del swap, se corta antes del paso siguiente (antes, la cuenta nueva firmaba un swap armado para la otra).
- **Una transacción cancelada o reemplazada en la wallet ya no se muestra como confirmada**; "Acelerar" actualiza el hash. Un hipo del RPC mientras se espera la confirmación ya no aborta el swap.
- **Sin conexión**, la cotización falla con "Sin conexión" en vez de quedar en "Cotizando…" para siempre.
- **Accesibilidad**: el foco vuelve al monto tras "Hacer otro swap", el popover de slippage se cierra al salir con Tab, el saldo insuficiente se anuncia desde el campo y el modo de alto contraste muestra el stepper.
- **Visual**: los detalles arrancan colapsados en teléfonos (spec), el header no se parte en dos filas de 300 a 599 px con ninguna red, el menú de redes abre bajo su botón y el eje del gráfico no corta etiquetas.
- **Formato**: las tasas mantienen 4 cifras significativas ("1 ETH = 0.5000 WETH"), los precios bajo un dólar también, y el gráfico respeta el horario de verano.

## DESIGN_NOTES

- **Fuente de verdad**: el mockup del canvas y su spec. Tokens en `app/swap/swap.css` (todo bajo `.sw`, igual que `.ox` en la landing): fondo `#0A0A0B`, superficie `#141416`, elevado `#1B1B1E`, hueso `#EEEAE2`, gris cálido `#9B978F`, líneas de hueso al 12/28/40 % y un solo acento, cornalina `#FF6A3D`. Geist para texto y Geist Mono para montos, direcciones y códigos.
- **Layout**: 1200 px útiles; gráfico 7/12 a la izquierda y swap 5/12 a la derecha. En teléfonos el swap va primero y las pestañas del gráfico bajan debajo del gráfico. Alto del gráfico: 383 / 320 / 240 px según el ancho.
- **Solo tema oscuro**, por decisión de marca (igual que la landing). En modo claro del sistema la página se ve igual.
- **Fondo 3D**: no se agregó a `/swap`. El proyecto ya tiene uno completo (la losa de ónix en WebGL de la landing) y el mockup aprobado de `/swap` es plano para que nada compita con montos y firmas. Si se quiere, el siguiente paso sería una variante tranquila de esa losa solo en los márgenes.
- **Movimiento** (motion 14 + CSS): press con spring en el botón principal, invertir y Máx; los pills viajan en arco al invertir (FLIP con Web Animations); el anillo de la cotización se llena en 12 s; skeletons con barrido; el diálogo y la hoja entran y salen. Todo es instantáneo con movimiento reducido (la preferencia es la misma de la landing).
- **Monogramas** en vez de logos de tokens: no usamos logos de terceros sin permiso; la letra va a 12 px como mínimo.
- **RainbowKit** con el tema de la landing (acento cornalina, superficies ónix, radios de 2–4 px) y en español (`es-419`).

### Checklist de 2 minutos en el celular

1. Abre `/swap` sin wallet: se ve el panel apagado, "Conectar wallet" en cornalina y el gráfico de ETH. Sin scroll horizontal.
2. Toca la red del header y elige otra: el gráfico y los tokens cambian.
3. Conecta la wallet: aparecen saldos en los campos y la lista de saldos abajo.
4. Escribe un monto con coma ("0,01"): pasa a punto, aparece "Cotizando…" y luego la cotización, la tasa y los detalles.
5. Toca el token que pagas: sube la hoja; busca "usdc"; cierra con la X y el foco vuelve al botón del token.
6. Toca el engranaje, prueba 6 %: aparece el aviso de slippage alto; vuelve a 0.5 %.
7. Toca invertir: los tokens viajan y el monto se limpia.
8. Toca "Cambiar ETH por USDC" y rechaza la firma en la wallet: queda "Detenido" con "Cancelaste la firma en tu wallet" y el botón vuelve a estar listo.
9. Gira el teléfono y vuelve: nada se corta ni se superpone.
