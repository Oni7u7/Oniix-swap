"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { mainnet } from "viem/chains";
import { useAccount, useChainId } from "wagmi";
import { CHAIN_METADATA, isSupportedChainId, type SupportedChainId } from "@/lib/chains";
import { DEFAULT_SLIPPAGE_PERCENT } from "@/lib/constants";
import { isStableSymbol } from "@/lib/format";
import { useBalances, type UseBalancesResult } from "@/lib/hooks/useBalances";
import { useMounted } from "@/lib/hooks/useMounted";
import { getTokensForChain, type TokenInfo } from "@/lib/tokens";
import { BalancesSection } from "./BalancesSection";
import { ChartSection } from "./ChartSection";
import { SwapPanel, type OffReason, type PanelMode } from "./SwapPanel";
import { useSwapSession } from "./SwapSession";
import type { PickerSide } from "./TokenPicker";

interface Pair {
  chainId: SupportedChainId;
  tokenIn: string;
  tokenOut: string;
}

/** Par por defecto de cada red: el token nativo → USDC. */
function defaultPair(chainId: SupportedChainId): Pair {
  const tokens = getTokensForChain(chainId);
  const native = tokens.find((t) => t.isNative) ?? tokens[0]!;
  const usdc = tokens.find((t) => t.symbol === "USDC") ?? tokens[1]!;
  return { chainId, tokenIn: native.address, tokenOut: usdc.address };
}

/**
 * Raíz de composición: el par (red, tokens), el monto y el slippage viven acá porque los
 * comparten el panel, el gráfico (qué token mostrar) y los saldos. El precio y los saldos
 * tienen sus propias queries: un fallo del gráfico no toca el swap.
 *
 * Escritorio: gráfico 7/12 a la izquierda y swap 5/12 a la derecha. Teléfono: el swap
 * primero (flex row-reverse que se envuelve).
 */
export function SwapWorkspace() {
  const mounted = useMounted();
  const { address, isConnected, chainId: accountChainId } = useAccount();
  const configChainId = useChainId();
  const session = useSwapSession();
  const balances = useBalances();

  const connected = mounted && isConnected;
  const walletSupported = connected && accountChainId !== undefined && isSupportedChainId(accountChainId);
  const offReason: OffReason = connected && !walletSupported ? "unsupported" : "disconnected";
  const locked = session.isBusy || session.state.step === "success";
  const errored = session.state.step === "error";

  // Red efectiva: la del wallet si está soportada; sin wallet (o con una red no soportada),
  // la de wagmi (Ethereum hasta que el visitante elija otra). Durante un swap, y mientras
  // su error está en pantalla, se mantiene la red en la que corrió aunque el wallet cambie:
  // así se lee el aviso ("Vuelve a Base y reintenta") y reintentar vuelve a esa red.
  const liveChainId: SupportedChainId = walletSupported
    ? (accountChainId as SupportedChainId)
    : isSupportedChainId(configChainId)
      ? configChainId
      : mainnet.id;
  const chainId: SupportedChainId =
    (locked || errored) && session.state.chainId ? session.state.chainId : liveChainId;

  const [pair, setPair] = useState<Pair>(() => defaultPair(chainId));
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState(DEFAULT_SLIPPAGE_PERCENT);
  const [altFor, setAltFor] = useState<string | null>(null);

  // Cada red tiene direcciones distintas: al cambiar de red, volver al par por defecto.
  // Se ajusta durante el render (patrón de React para "resetear estado cuando cambia una
  // prop"), sin un frame extra.
  if (pair.chainId !== chainId) {
    setPair(defaultPair(chainId));
    setAmount("");
  }

  // Con un error en pantalla, si la wallet cambia de red DESPUÉS, el usuario siguió de
  // largo: se quita el stepper y el panel sigue a la red nueva. (Un cambio de red que
  // causó el error ya ocurrió antes de que el error aparezca, así que no lo borra.)
  const { reset } = session;
  const errorChainRef = useRef<SupportedChainId | null>(null);
  useEffect(() => {
    if (!errored) {
      errorChainRef.current = null;
      return;
    }
    if (errorChainRef.current === null) {
      errorChainRef.current = liveChainId;
      return;
    }
    if (errorChainRef.current !== liveChainId) reset();
  }, [errored, liveChainId, reset]);

  const tokens = useMemo(() => getTokensForChain(chainId), [chainId]);
  const tokenIn: TokenInfo = tokens.find((t) => t.address === pair.tokenIn) ?? tokens[0]!;
  const tokenOut: TokenInfo = tokens.find((t) => t.address === pair.tokenOut) ?? tokens[1]!;

  // Qué token grafica: STABLES = USDC y DAI. Si exactamente un lado es stable, el otro;
  // si no, el que recibes. "Ver {otro}" solo cuando ninguno es stable.
  const inStable = isStableSymbol(tokenIn.symbol);
  const outStable = isStableSymbol(tokenOut.symbol);
  const baseToken = inStable !== outStable ? (inStable ? tokenOut : tokenIn) : tokenOut;
  const otherToken = !inStable && !outStable ? (baseToken === tokenOut ? tokenIn : tokenOut) : null;
  const pairKey = `${chainId}:${tokenIn.address}:${tokenOut.address}`;
  // "Ver {otro}" vuelve al token por defecto cuando cambia el par o la red.
  if (altFor !== null && altFor !== pairKey) setAltFor(null);
  const showAlt = otherToken !== null && altFor === pairKey;
  const chartToken = showAlt && otherToken ? otherToken : baseToken;
  const chartAlt = otherToken ? (showAlt ? baseToken : otherToken) : null;

  const mode: PanelMode = locked ? "locked" : connected && walletSupported ? "live" : "off";

  const selectToken = (side: PickerSide, token: TokenInfo) => {
    if (token.address === (side === "pay" ? pair.tokenIn : pair.tokenOut)) return;
    setPair((p) => (side === "pay" ? { ...p, tokenIn: token.address } : { ...p, tokenOut: token.address }));
    // El monto se conserva; si el token nuevo tiene menos decimales, se recorta.
    if (side === "pay") {
      setAmount((a) => {
        const [int, frac = ""] = a.split(".");
        if (frac.length <= token.decimals) return a;
        return token.decimals > 0 ? `${int}.${frac.slice(0, token.decimals)}` : int!;
      });
    }
  };

  // Los saldos son de la red del wallet; si el panel sigue en la red del swap (por un
  // error), no se mezclan saldos de otra red.
  const panelBalances: UseBalancesResult =
    balances.chainId === chainId ? balances : { ...balances, balances: [], byAddress: () => undefined };

  return (
    <div className="sw-grid">
      <SwapPanel
        mode={mode}
        offReason={offReason}
        chainId={chainId}
        address={address}
        tokens={tokens}
        tokenIn={tokenIn}
        tokenOut={tokenOut}
        amount={amount}
        slippage={slippage}
        balances={panelBalances}
        onAmountChange={setAmount}
        onSlippageChange={setSlippage}
        onSelectToken={selectToken}
        onInvert={() => {
          setPair((p) => ({ ...p, tokenIn: p.tokenOut, tokenOut: p.tokenIn }));
          setAmount("");
        }}
        onSwapConfirmed={() => void balances.refetch()}
        onNewSwap={() => setAmount("")}
      />
      <div className="sw-col">
        <ChartSection
          token={chartToken}
          alt={chartAlt}
          onShowAlt={() => setAltFor((current) => (current === pairKey ? null : pairKey))}
        />
        {mode !== "off" && balances.chainId !== null && (
          <BalancesSection
            chainName={CHAIN_METADATA[balances.chainId].name}
            balances={balances.balances}
            isFetching={balances.isFetching}
            onRefresh={() => void balances.refetch()}
          />
        )}
      </div>
    </div>
  );
}
