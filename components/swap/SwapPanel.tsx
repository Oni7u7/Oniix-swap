"use client";

import { useChainModal, useConnectModal } from "@rainbow-me/rainbowkit";
import { useQueryClient } from "@tanstack/react-query";
import { m } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { formatUnits, parseUnits, type Address } from "viem";
import { useMotionPref } from "@/components/landing/MotionPref";
import { CHAIN_METADATA, type SupportedChainId } from "@/lib/chains";
import {
  formatRate,
  formatSlippage,
  formatTokenAmount,
  formatTokenUnits,
  formatUsd,
  isValidDecimalAmount,
  normalizeAmountInput,
  toBaseUnits,
} from "@/lib/format";
import type { UseBalancesResult } from "@/lib/hooks/useBalances";
import { fetchQuote, quoteQueryKey, useDebouncedQuote, type QuoteParams } from "@/lib/hooks/useDebouncedQuote";
import { useIsPhone } from "@/lib/hooks/useMediaQuery";
import { usePriceCurrent } from "@/lib/hooks/usePriceCurrent";
import { buildStepper, quoteErrorCopy } from "@/lib/swap-copy";
import type { TokenInfo } from "@/lib/tokens";
import { getQuoteOutputAmount, isUniswapXQuote, type QuoteResponse } from "@/lib/types/trading-api";
import { ArrowUpRight, ChevronDown, ErrorOctagon, Gear, InvertIcon, SwapHorizontal, Warning } from "./icons";
import { HIGH_SLIPPAGE_PERCENT, SlippagePopover } from "./SlippagePopover";
import { Stepper } from "./Stepper";
import { TokenMark } from "./TokenMark";
import { TokenPicker, type PickerSide } from "./TokenPicker";
import { useFitText } from "./useFitText";
import { useSwapSession } from "./SwapSession";

/** off: sin wallet o red no soportada · live: interactivo · locked: swap en curso o confirmado. */
export type PanelMode = "off" | "live" | "locked";
export type OffReason = "disconnected" | "unsupported";

interface SwapPanelProps {
  mode: PanelMode;
  offReason: OffReason;
  chainId: SupportedChainId;
  address: Address | undefined;
  tokens: TokenInfo[];
  tokenIn: TokenInfo;
  tokenOut: TokenInfo;
  amount: string;
  slippage: number;
  balances: UseBalancesResult;
  onAmountChange: (value: string) => void;
  onSlippageChange: (value: number) => void;
  onSelectToken: (side: PickerSide, token: TokenInfo) => void;
  onInvert: () => void;
  onSwapConfirmed: () => void;
  onNewSwap: () => void;
}

const SPRING = { type: "spring", stiffness: 400, damping: 22 } as const;

function safeBigInt(value: string | null | undefined): bigint | null {
  if (!value || !/^\d+$/.test(value)) return null;
  return BigInt(value);
}

/** Recorta un decimal humano a `max` decimales sin redondear (y sin ceros de cola). */
function truncateDecimals(human: string, max: number): string {
  const [int, frac = ""] = human.split(".");
  const cut = frac.slice(0, max).replace(/0+$/, "");
  return cut ? `${int}.${cut}` : int!;
}

function minOutput(outputRaw: bigint, slippage: number): bigint {
  const bps = BigInt(Math.round(slippage * 100));
  return (outputRaw * (BigInt(10_000) - bps)) / BigInt(10_000);
}

export function SwapPanel(props: SwapPanelProps) {
  const {
    mode,
    offReason,
    chainId,
    address,
    tokens,
    tokenIn,
    tokenOut,
    amount,
    slippage,
    balances,
    onAmountChange,
    onSlippageChange,
    onSelectToken,
    onInvert,
    onSwapConfirmed,
    onNewSwap,
  } = props;

  const { state: swapState, executeSwap, reset, isBusy } = useSwapSession();
  const { openConnectModal } = useConnectModal();
  const { openChainModal } = useChainModal();
  const { reduced } = useMotionPref();
  const queryClient = useQueryClient();

  const step = swapState.step;
  const live = mode === "live";
  const locked = mode === "locked";
  const off = mode === "off";
  const success = step === "success";
  const chainMeta = CHAIN_METADATA[chainId];

  /* ---------------------------------------------------------------- cotización */

  // "5." mientras se escribe cuenta como 5: no hace falta esperar al decimal para cotizar.
  const amountClean = amount.endsWith(".") ? amount.slice(0, -1) : amount;
  const amountValid = isValidDecimalAmount(amountClean);
  const amountBase = useMemo(() => {
    if (!amountValid) return null;
    try {
      return toBaseUnits(amountClean, tokenIn.decimals);
    } catch {
      return null;
    }
  }, [amountClean, amountValid, tokenIn.decimals]);
  const sameToken = tokenIn.address.toLowerCase() === tokenOut.address.toLowerCase();

  const quoteParams = useMemo<QuoteParams | null>(() => {
    if (off || !address || !amountBase || sameToken) return null;
    return {
      chainId,
      swapper: address,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amountBaseUnits: amountBase,
      type: "EXACT_INPUT",
      slippageTolerance: slippage,
      // Sin routingPreference: la Trading API real no acepta "CLASSIC" (400, probado en
      // vivo). Si la ruta resulta UniswapX, el botón queda bloqueado (ver README).
    };
  }, [off, address, amountBase, sameToken, chainId, tokenIn.address, tokenOut.address, slippage]);

  const quote = useDebouncedQuote(quoteParams, { paused: locked });
  // Tras un refresco fallido TanStack conserva la cotización anterior: con error no se usa.
  const liveQuote = live && quote.error === null ? quote.quote : null;
  const displayQuote: QuoteResponse | null = locked ? (swapState.executedQuote ?? quote.quote) : liveQuote;
  const gasless = displayQuote !== null && isUniswapXQuote(displayQuote);
  const outputRaw = useMemo(() => {
    if (!displayQuote) return null;
    try {
      return safeBigInt(getQuoteOutputAmount(displayQuote));
    } catch {
      return null;
    }
  }, [displayQuote]);
  const outputHuman = outputRaw !== null ? formatUnits(outputRaw, tokenOut.decimals) : null;
  const outputText = outputHuman !== null ? formatTokenAmount(outputHuman, tokenOut.symbol) : null;

  const quoteError = live ? quote.error : null;
  const quoting = live && amountValid && !sameToken && quote.isLoading;
  const classicReady = live && liveQuote !== null && !gasless && quoteError === null;
  const minRaw = classicReady && outputRaw !== null ? minOutput(outputRaw, slippage) : null;
  const minText = minRaw !== null ? formatTokenUnits(minRaw, tokenOut.decimals, tokenOut.symbol, { truncate: true }) : null;

  // Mínimo del popover: con la última cotización clásica del mismo par y monto mientras
  // llega la nueva (el cambio de slippage pide otra cotización).
  const pairAmountKey = `${chainId}:${tokenIn.address}:${tokenOut.address}:${amountBase}`;
  const [slipBase, setSlipBase] = useState<{ key: string; outputRaw: bigint } | null>(null);
  const readoutBase =
    classicReady && outputRaw !== null
      ? outputRaw
      : quoting && slipBase?.key === pairAmountKey
        ? slipBase.outputRaw
        : null;
  const readout: string | "loading" | null =
    readoutBase !== null
      ? `${formatTokenUnits(minOutput(readoutBase, slippage), tokenOut.decimals, tokenOut.symbol, { truncate: true })} ${tokenOut.symbol}`
      : quoting
        ? "loading"
        : null;

  // Región QUOTE LIVE: una frase por cotización nueva (cambio de monto, par o slippage),
  // nunca en el refresco de 12 s. Patrón de React para "estado derivado de un cambio".
  const [announced, setAnnounced] = useState<{ key: string | null; text: string }>({ key: null, text: "" });
  if (quote.quoteKey === null && announced.key !== null) setAnnounced({ key: null, text: "" });
  if (classicReady && quote.quoteKey && announced.key !== quote.quoteKey && outputText && minText) {
    setAnnounced({
      key: quote.quoteKey,
      text: `Recibes aproximadamente ${outputText} ${tokenOut.symbol}. Mínimo a recibir ${minText} ${tokenOut.symbol}.`,
    });
  }

  /* ---------------------------------------------------------------- precios y saldos */

  const priceIn = usePriceCurrent(live ? tokenIn.symbol : null);
  const priceOut = usePriceCurrent(live ? tokenOut.symbol : null);
  const payUsd = live && amountValid && priceIn.data !== undefined ? formatUsd(Number(amountClean) * priceIn.data) : null;
  const recvUsd =
    live && outputHuman !== null && !quoting && quoteError === null && priceOut.data !== undefined ? formatUsd(Number(outputHuman) * priceOut.data) : null;

  const balIn = balances.byAddress(tokenIn.address);
  const balOut = balances.byAddress(tokenOut.address);
  const insufficient = live && amountBase !== null && balIn?.raw != null && BigInt(amountBase) > balIn.raw;

  const handleMax = () => {
    if (!balIn?.raw) return;
    let raw = balIn.raw;
    if (tokenIn.isNative) {
      const reserve = parseUnits(chainMeta.gasReserve, tokenIn.decimals);
      raw = raw > reserve ? raw - reserve : BigInt(0);
      changeAmount(truncateDecimals(formatUnits(raw, tokenIn.decimals), 6));
    } else {
      changeAmount(formatUnits(raw, tokenIn.decimals));
    }
  };

  /* ---------------------------------------------------------------- acciones */

  const editing = () => {
    // Editar el formulario después de un error quita el stepper.
    if (step === "error") reset();
  };
  const changeAmount = (value: string) => {
    editing();
    onAmountChange(value);
  };
  const changeSlippage = (value: number) => {
    if (classicReady && outputRaw !== null) setSlipBase({ key: pairAmountKey, outputRaw });
    editing();
    onSlippageChange(value);
  };

  const isPhone = useIsPhone();
  const [detailsPref, setDetailsPref] = useState<boolean | null>(null);
  const detailsOpen = detailsPref ?? !isPhone;
  const [rateInverted, setRateInverted] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);
  const [pickerSide, setPickerSide] = useState<PickerSide | null>(null);
  const [turns, setTurns] = useState(0);

  const slipBtnRef = useRef<HTMLButtonElement>(null);
  const payPillRef = useRef<HTMLButtonElement>(null);
  const recvPillRef = useRef<HTMLButtonElement>(null);
  const ghostRef = useRef<HTMLAnchorElement>(null);
  const flipRef = useRef<{ pay: DOMRect; recv: DOMRect } | null>(null);

  const closeSlippage = useCallback((returnFocus: boolean) => {
    setSlipOpen(false);
    if (returnFocus) slipBtnRef.current?.focus();
  }, [setSlipOpen]);

  const handleInvert = () => {
    if (!reduced && payPillRef.current && recvPillRef.current) {
      flipRef.current = { pay: payPillRef.current.getBoundingClientRect(), recv: recvPillRef.current.getBoundingClientRect() };
    }
    setTurns((t) => t + 1);
    editing();
    onInvert();
  };

  // FLIP del invertir: cada pill arranca donde estaba su token y viaja en arco a su lugar.
  useLayoutEffect(() => {
    const from = flipRef.current;
    flipRef.current = null;
    const pay = payPillRef.current;
    const recv = recvPillRef.current;
    if (!from || !pay || !recv) return;
    const travel = (el: HTMLElement, start: DOMRect, bow: number) => {
      const now = el.getBoundingClientRect();
      const dx = start.left - now.left;
      const dy = start.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx / 2 + bow}px, ${dy / 2}px)`, offset: 0.5 },
          { transform: "none" },
        ],
        { duration: 900, easing: "cubic-bezier(0.7, 0, 0.2, 1)" }
      );
    };
    travel(pay, from.recv, -28);
    travel(recv, from.pay, 28);
  }, [tokenIn.address, tokenOut.address]);

  const handleSwap = async () => {
    if (isBusy || !address || !amountBase || !liveQuote || !quoteParams) return;
    setSlipOpen(false);
    const params = quoteParams;
    const hash = await executeSwap({
      chainId,
      walletAddress: address,
      tokenIn,
      amountBaseUnits: amountBase,
      currentQuote: liveQuote,
      refetchQuote: async () => {
        try {
          const data = await queryClient.fetchQuery({
            queryKey: quoteQueryKey(params),
            queryFn: () => fetchQuote(params),
            staleTime: 0,
            // Sin conexión, fetch debe fallar ("Sin conexión") y no quedar en pausa.
            networkMode: "always",
          });
          return { data };
        } catch (error) {
          return { error };
        }
      },
    });
    if (hash) onSwapConfirmed();
    else setDetailsPref(false);
  };

  // Al confirmar, el foco pasa a "Ver swap en {explorador}"; con "Hacer otro swap", al monto.
  const focusPayRef = useRef(false);
  useEffect(() => {
    if (success) ghostRef.current?.focus();
  }, [success]);
  useEffect(() => {
    if (live && focusPayRef.current) {
      focusPayRef.current = false;
      payInputRef.current?.focus();
    }
  }, [live]);

  /* ---------------------------------------------------------------- vista */

  const stepper = useMemo(() => buildStepper(swapState, tokenOut.symbol), [swapState, tokenOut.symbol]);
  const showStepper = stepper !== null && (locked || step === "error");

  const payInputRef = useRef<HTMLInputElement>(null);
  const payRowRef = useRef<HTMLDivElement>(null);
  const recvTextRef = useRef<HTMLOutputElement>(null);
  const recvRowRef = useRef<HTMLDivElement>(null);
  const recvDisplay = off || amount === "" ? "0" : quoting ? "" : quoteError ? "—" : (outputText ?? "0");
  useFitText(payInputRef, payRowRef, amount);
  useFitText(recvTextRef, recvRowRef, recvDisplay);

  const highSlippage = slippage >= HIGH_SLIPPAGE_PERCENT;
  const rateText =
    classicReady && outputHuman !== null
      ? rateInverted
        ? formatRate(outputHuman, amountClean, tokenOut.symbol, tokenIn.symbol)
        : formatRate(amountClean, outputHuman, tokenIn.symbol, tokenOut.symbol)
      : null;
  const gasUsd =
    classicReady && liveQuote && !isUniswapXQuote(liveQuote) && liveQuote.quote.gasFeeUSD
      ? formatUsd(Number(liveQuote.quote.gasFeeUSD))
      : null;

  type Primary =
    | { kind: "connect" }
    | { kind: "switch" }
    | { kind: "busy" }
    | { kind: "success" }
    | { kind: "disabled"; label: string }
    | { kind: "swap"; label: string };
  let primary: Primary;
  if (locked && isBusy) primary = { kind: "busy" };
  else if (locked && success) primary = { kind: "success" };
  else if (off) primary = offReason === "unsupported" ? { kind: "switch" } : { kind: "connect" };
  else if (amount === "") primary = { kind: "disabled", label: "Ingresa un monto" };
  else if (!amountValid || amountBase === null) primary = { kind: "disabled", label: "Ingresa un monto válido" };
  else if (quoting) primary = { kind: "disabled", label: "Cotizando…" };
  else if (quoteError) primary = { kind: "disabled", label: "Sin cotización disponible" };
  else if (gasless) primary = { kind: "disabled", label: "Ruta gasless no soportada" };
  else if (insufficient) primary = { kind: "disabled", label: `Saldo insuficiente de ${tokenIn.symbol}` };
  else if (liveQuote) primary = { kind: "swap", label: `Cambiar ${tokenIn.symbol} por ${tokenOut.symbol}` };
  else primary = { kind: "disabled", label: "Cotizando…" };

  const quoteErrorText = quoteError ? quoteErrorCopy(quoteError.status) : null;
  const stepErrorKind = step === "error" ? swapState.error?.kind : undefined;
  const stepCarriesQuoteError = stepErrorKind === "requote" || stepErrorKind === "offline";
  const gaslessRouting = gasless && displayQuote ? displayQuote.routing : null;

  // Solo el saldo insuficiente se anuncia desde el campo: los montos "inválidos" que se
  // pueden escribir ("0", "0.", "0.0") son prefijos de un monto válido mientras se tipea.
  const amountProblem = insufficient ? `Saldo insuficiente de ${tokenIn.symbol}.` : null;
  const payDescribedBy = [
    payUsd && live ? "pay-usd" : null,
    live && balIn && !balIn.error ? "pay-bal" : null,
    amountProblem ? "pay-error" : null,
  ]
    .filter(Boolean)
    .join(" ");

  const pillState = off ? "off" : locked ? "locked" : "on";

  return (
    <section aria-labelledby="swap-title" className="sw-panel">
      <div className="sw-panel__head">
        <h2 id="swap-title" className="sw-panel__title">
          Intercambiar
        </h2>
        <button
          ref={slipBtnRef}
          type="button"
          className="sw-slipbtn sw-hover"
          aria-haspopup="dialog"
          aria-expanded={slipOpen}
          disabled={locked}
          onClick={() => setSlipOpen((o) => !o)}
        >
          <Gear />
          <span className="sw-slipbtn__label">Slippage</span>
          <span className="sw-slipbtn__value">
            {highSlippage && (
              <span className="sw-slipbtn__warn">
                <Warning size={14} />
              </span>
            )}
            {formatSlippage(slippage)}
          </span>
          <span className="sw-sr">{highSlippage ? " (alto), ajustes" : ", ajustes"}</span>
        </button>
      </div>

      {slipOpen && !locked && (
        <SlippagePopover
          value={slippage}
          onChange={changeSlippage}
          onClose={closeSlippage}
          minReceived={readout}
          triggerRef={slipBtnRef}
        />
      )}

      <div className="sw-fields">
        {/* ---------- Pagas ---------- */}
        <div className="sw-field sw-field--pay" data-field="pay">
          <div className="sw-field__top">
            <label htmlFor="pay-amount" className="sw-field__label">
              Pagas
            </label>
          </div>
          <div className="sw-field__row" ref={payRowRef}>
            <input
              ref={payInputRef}
              id="pay-amount"
              className="sw-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              placeholder="0"
              value={off ? "" : amount}
              disabled={off || locked}
              aria-describedby={payDescribedBy || undefined}
              aria-invalid={amountProblem ? true : undefined}
              onChange={(e) => {
                const next = normalizeAmountInput(e.target.value, tokenIn.decimals);
                if (next !== null) changeAmount(next);
              }}
            />
            <TokenPill
              ref={payPillRef}
              token={tokenIn}
              state={pillState}
              side="pay"
              onClick={() => setPickerSide("pay")}
            />
          </div>
          {live && (
            <div className="sw-field__meta">
              {payUsd ? (
                <span id="pay-usd" className="sw-usd">
                  {`≈ ${payUsd}`}
                </span>
              ) : (
                <span />
              )}
              <Balance
                id="pay-bal"
                token={tokenIn}
                balance={balIn}
                max={
                  balIn?.raw ? (
                    <m.button type="button" className="sw-max" onClick={handleMax} whileTap={{ scale: 0.94 }} transition={SPRING}>
                      <span className="sw-max__chip">Máx</span>
                      <span className="sw-sr">
                        {tokenIn.isNative
                          ? `: usar el saldo de ${tokenIn.symbol} menos una reserva para el gas`
                          : `: usar todo el saldo de ${tokenIn.symbol}`}
                      </span>
                    </m.button>
                  ) : null
                }
              />
            </div>
          )}
          <span id="pay-error" className="sw-sr" aria-live="polite">
            {amountProblem ?? ""}
          </span>
        </div>

        {/* ---------- Invertir ---------- */}
        <div className="sw-invert">
          <m.button
            type="button"
            className="sw-invert__btn"
            aria-label="Invertir tokens"
            disabled={!live}
            onClick={handleInvert}
            whileTap={live ? { scale: 0.92 } : undefined}
            transition={SPRING}
          >
            <span className="sw-invert__sq">
              <InvertIcon size={20} style={{ transform: `rotate(${turns * 180}deg)` }} />
            </span>
          </m.button>
        </div>

        {/* ---------- Recibes ---------- */}
        <div className="sw-field sw-field--recv" data-field="recv">
          <div className="sw-field__top">
            <label htmlFor="receive-amount" className="sw-field__label">
              Recibes
            </label>
            {locked ? (
              <span className="sw-estimado">Estimado</span>
            ) : live && (liveQuote || quoteError) && !quoting ? (
              <RefreshRing
                key={quoteError ? `e${quote.errorUpdatedAt}` : `d${quote.dataUpdatedAt}`}
                since={quoteError ? quote.errorUpdatedAt : quote.dataUpdatedAt}
                refreshing={quote.isRefreshing}
                error={quoteError !== null}
              />
            ) : null}
          </div>
          <div className="sw-field__row" ref={recvRowRef}>
            {quoting ? (
              <output id="receive-amount" htmlFor="pay-amount" aria-live="off" aria-busy="true" className="sw-amount sw-amount--skel" ref={recvTextRef}>
                <span className="sw-skel" style={{ width: 176, maxWidth: "100%", height: 28 }} aria-hidden="true" />
                <span className="sw-sr">Cotizando…</span>
              </output>
            ) : (
              <output
                id="receive-amount"
                htmlFor="pay-amount"
                aria-live="off"
                ref={recvTextRef}
                className={`sw-amount${off || amount === "" || quoteError || gasless || outputText === null ? " sw-amount--muted" : ""}`}
              >
                {quoteError && !off && amount !== "" ? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="sw-sr">Sin cotización</span>
                  </>
                ) : (
                  <span key={quote.quoteKey ?? "none"} className="sw-amount__val">
                    {recvDisplay}
                  </span>
                )}
              </output>
            )}
            <TokenPill
              ref={recvPillRef}
              token={tokenOut}
              state={pillState}
              side="receive"
              onClick={() => setPickerSide("receive")}
            />
          </div>
          {live && (
            <div className="sw-field__meta">
              {recvUsd ? (
                <span id="receive-usd" className="sw-usd">
                  {`≈ ${recvUsd}`}
                </span>
              ) : quoting ? (
                <span className="sw-skel" style={{ width: 96, height: 12 }} aria-hidden="true" />
              ) : (
                <span />
              )}
              <Balance id="receive-bal" token={tokenOut} balance={balOut} max={null} />
            </div>
          )}
        </div>
      </div>

      {/* Avisos de la cotización: región siempre montada (se anuncia al cambiar). */}
      <div role="status">
        {live && quoteErrorText && !stepCarriesQuoteError && (
          <Notice icon="error" title={quoteErrorText.title} body={quoteErrorText.body} micro={quoteErrorText.status !== undefined ? { label: "Código HTTP", value: String(quoteErrorText.status) } : undefined} />
        )}
        {live && !quoteErrorText && gasless && stepErrorKind !== "gasless" && (
          <Notice
            icon="warning"
            title="Uniswap propone una ruta gasless (UniswapX)"
            body="Esta versión todavía no ejecuta esas rutas. Prueba otro monto o espera la próxima cotización (cada 12 s): a veces vuelve una ruta clásica."
            micro={gaslessRouting ? { label: "Tipo de ruta", value: gaslessRouting } : undefined}
          />
        )}
      </div>

      {showStepper && stepper && <Stepper model={stepper} />}

      {!locked && quoting && (
        <div className="sw-quoting-row" aria-hidden="true">
          <span className="sw-skel" style={{ width: 168, height: 12 }} />
          <span className="sw-skel" style={{ width: 72, height: 12 }} />
        </div>
      )}

      {!locked && classicReady && rateText && (
        <>
          <div className="sw-rate">
            <button type="button" className="sw-rate__btn" onClick={() => setRateInverted((v) => !v)}>
              {rateText}
              <span className="sw-icon">
                <SwapHorizontal />
              </span>
              <span className="sw-sr">, invertir la tasa</span>
            </button>
            <button
              type="button"
              className="sw-details-btn sw-hover"
              aria-expanded={detailsOpen}
              aria-controls="quote-details"
              onClick={() => setDetailsPref(!detailsOpen)}
            >
              Detalles<span className="sw-sr"> de la cotización</span>
              <ChevronDown />
            </button>
          </div>
          <dl id="quote-details" className="sw-details" hidden={!detailsOpen}>
            <div className="sw-details__row">
              <dt>Mínimo a recibir</dt>
              <dd>{minText ? `${minText} ${tokenOut.symbol}` : "—"}</dd>
            </div>
            <div className="sw-details__row">
              <dt>Gas estimado</dt>
              <dd>{gasUsd ?? "—"}</dd>
            </div>
            <div className="sw-details__row">
              <dt>Slippage máximo</dt>
              <dd>{formatSlippage(slippage)}</dd>
            </div>
          </dl>
        </>
      )}

      {/* ---------- Acción principal ---------- */}
      {primary.kind === "success" ? (
        <>
          <a
            ref={ghostRef}
            className="sw-ghost sw-hover"
            href={swapState.swapTxHash && swapState.chainId ? `${CHAIN_METADATA[swapState.chainId].explorerBaseUrl}/tx/${swapState.swapTxHash}` : chainMeta.explorerBaseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {`Ver swap en ${CHAIN_METADATA[swapState.chainId ?? chainId].explorerName}`}
            <ArrowUpRight />
            <span className="sw-sr"> (se abre en otra pestaña)</span>
          </a>
          <button
            type="button"
            className="sw-textbtn"
            onClick={() => {
              focusPayRef.current = true;
              reset();
              onNewSwap();
            }}
          >
            Hacer otro swap
          </button>
        </>
      ) : (
        <m.button
          type="button"
          className="sw-primary"
          disabled={primary.kind === "disabled"}
          aria-disabled={primary.kind === "busy" ? true : undefined}
          whileTap={primary.kind === "swap" || primary.kind === "connect" || primary.kind === "switch" ? { scale: 0.98 } : undefined}
          transition={SPRING}
          onClick={() => {
            if (primary.kind === "connect") openConnectModal?.();
            else if (primary.kind === "switch") openChainModal?.();
            else if (primary.kind === "swap") void handleSwap();
            // busy: el clic no hace nada (aria-disabled conserva el foco).
          }}
        >
          {primary.kind === "connect"
            ? "Conectar wallet"
            : primary.kind === "switch"
              ? "Cambiar a una red soportada"
              : primary.kind === "busy"
                ? "Swap en curso…"
                : primary.label}
        </m.button>
      )}

      {off && (
        <p className="sw-note">
          {offReason === "unsupported"
            ? "Tu wallet está en una red que Oniix no soporta: cambia a Ethereum, Base, Optimism, Polygon o Arbitrum."
            : "Conecta tu wallet para cotizar y ver tus saldos."}
        </p>
      )}
      <p className={`sw-note${off ? " sw-note--tight" : ""}`}>Corre en mainnet, con dinero real.</p>

      {/* Regiones aria-live siempre montadas: cotización nueva y avance del swap. */}
      <p aria-live="polite" className="sw-sr">
        {/* Mientras dura el swap la frase no se vacía: si no, al terminar se reinsertaría y se
            volvería a anunciar. Con el monto vacío (quoteKey null) queda vacía. */}
        {!off && announced.key !== null && announced.key === quote.quoteKey ? announced.text : ""}
      </p>
      <p aria-live="polite" className="sw-sr">
        {stepper && showStepper ? stepper.live : ""}
      </p>

      <TokenPicker
        side={pickerSide}
        chainName={chainMeta.name}
        tokens={tokens}
        selected={pickerSide === "receive" ? tokenOut : tokenIn}
        other={pickerSide === "receive" ? tokenIn : tokenOut}
        balanceOf={(t) => balances.byAddress(t.address)}
        reducedMotion={reduced}
        onSelect={(token) => {
          if (pickerSide) {
            editing();
            onSelectToken(pickerSide, token);
          }
        }}
        onClose={() => {
          const side = pickerSide;
          setPickerSide(null);
          (side === "receive" ? recvPillRef : payPillRef).current?.focus();
        }}
      />
    </section>
  );
}

/* ================================================================ piezas */

interface TokenPillProps {
  token: TokenInfo;
  state: "on" | "off" | "locked";
  side: PickerSide;
  onClick: () => void;
  ref: Ref<HTMLButtonElement>;
}

function TokenPill({ token, state, side, onClick, ref }: TokenPillProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={`sw-pill sw-hover${state === "off" ? " sw-pill--off" : ""}${state === "locked" ? " sw-pill--locked" : ""}`}
      aria-haspopup="dialog"
      disabled={state !== "on"}
      onClick={onClick}
      data-token={token.address}
    >
      <TokenMark symbol={token.symbol} off={state === "off"} />
      <span>{token.symbol}</span>
      {state !== "locked" && (
        <span className="sw-icon">
          <ChevronDown />
        </span>
      )}
      <span className="sw-sr">{side === "pay" ? ", cambiar el token que pagas" : ", cambiar el token que recibes"}</span>
    </button>
  );
}

function Balance({
  id,
  token,
  balance,
  max,
}: {
  id: string;
  token: TokenInfo;
  balance: UseBalancesResult["balances"][number] | undefined;
  max: ReactNode;
}) {
  if (!balance || balance.error) return null;
  if (balance.raw === null) {
    return (
      <span className="sw-bal">
        <span className="sw-skel" style={{ width: 64, height: 12 }} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="sw-bal">
      <span id={id} className="sw-bal__text">
        Saldo <span className="sw-bal__num">{formatTokenUnits(balance.raw, token.decimals, token.symbol, { truncate: true })}</span>
        <span className="sw-sr">{` ${token.symbol}`}</span>
      </span>
      {max}
    </span>
  );
}

function Notice({
  icon,
  title,
  body,
  micro,
}: {
  icon: "warning" | "error";
  title: string;
  body: string;
  micro?: { label: string; value: string };
}) {
  return (
    <div className="sw-notice">
      <span className="sw-notice__icon" aria-hidden="true">
        {icon === "error" ? <ErrorOctagon size={20} /> : <Warning size={20} />}
      </span>
      <div>
        <p className="sw-notice__title">{title}</p>
        <p className="sw-notice__body">{body}</p>
        {micro && (
          <p className="sw-notice__micro sw-micro">
            {`${micro.label} · `}
            <span className="sw-fg">{micro.value}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Anillo de refresco (R10): se llena en 12 s desde la última cotización; mientras se
 * refresca, un arco gira. La etiqueta dice hace cuánto llegó la cotización.
 */
function RefreshRing({ since, refreshing, error }: { since: number; refreshing: boolean; error: boolean }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  const label = refreshing
    ? "Actualizando la cotización"
    : error
      ? "Se reintenta cada 12 segundos"
      : `Cotización actualizada hace ${seconds} ${seconds === 1 ? "segundo" : "segundos"}`;
  return (
    <span role="img" className="sw-ring" aria-label={label} title={error ? "Se reintenta cada 12 segundos" : "Se renueva cada 12 segundos"}>
      <svg width={16} height={16} viewBox="0 0 24 24" fill="none" strokeWidth={2} aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.25" stroke="var(--line-strong)" />
        {refreshing ? (
          <path className="sw-ring__spin" d="M12 3.75a8.25 8.25 0 0 1 8.25 8.25" stroke="var(--fg)" />
        ) : (
          <circle className="sw-ring__fill" cx="12" cy="12" r="8.25" stroke="var(--muted)" transform="rotate(-90 12 12)" />
        )}
      </svg>
    </span>
  );
}
