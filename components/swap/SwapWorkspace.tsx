"use client";

import { useEffect, useMemo, useState } from "react";
import { mainnet } from "viem/chains";
import { useAccount, useChainId } from "wagmi";
import { CHAIN_METADATA, isSupportedChainId, type SupportedChainId } from "@/lib/chains";
import { DEFAULT_SLIPPAGE_PERCENT } from "@/lib/constants";
import { isStableSymbol } from "@/lib/format";
import { useBalances } from "@/lib/hooks/useBalances";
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

  // Red efectiva: la del wallet si está soportada; sin wallet (o con una red no soportada),
  // la de wagmi (Ethereum hasta que el visitante elija otra). Durante un swap se mantiene
  // la red en la que corre, aunque el wallet cambie.
  const liveChainId: SupportedChainId = walletSupported
    ? (accountChainId as SupportedChainId)
    : isSupportedChainId(configChainId)
      ? configChainId
      : mainnet.id;
  const chainId: SupportedChainId = locked && session.state.chainId ? session.state.chainId : liveChainId;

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

  // Cambiar de red después de un swap con error también quita el stepper.
  const { reset } = session;
  const errored = session.state.step === "error";
  useEffect(() => {
    if (errored) reset();
    // Solo al cambiar de red.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainId]);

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
  const showAlt = otherToken !== null && altFor === pairKey;
  const chartToken = showAlt && otherToken ? otherToken : baseToken;
  const chartAlt = otherToken ? (showAlt ? baseToken : otherToken) : null;

  const mode: PanelMode = locked ? "locked" : connected && walletSupported ? "live" : "off";

  const selectToken = (side: PickerSide, token: TokenInfo) => {
    setPair((p) => (side === "pay" ? { ...p, tokenIn: token.address } : { ...p, tokenOut: token.address }));
    setAmount("");
  };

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
        balances={balances}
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
