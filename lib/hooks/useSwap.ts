"use client";

import { getAccount, getPublicClient, getWalletClient, switchChain } from "@wagmi/core";
import { useCallback, useRef, useState } from "react";
import { useConfig } from "wagmi";
import type { Address, Hash, ReplacementReturnType, TransactionReceipt } from "viem";
import { RECEIPT_POLL_BACKOFF_MS, RECEIPT_WAIT_TIMEOUT_MS } from "@/lib/constants";
import type { SupportedChainId } from "@/lib/chains";
import { isUniswapPermitData, toSignTypedDataParams } from "@/lib/permit";
import type { TokenInfo } from "@/lib/tokens";
import {
  isUniswapXQuote,
  type ApprovalTransaction,
  type QuoteResponse,
  type SwapTransaction,
} from "@/lib/types/trading-api";
import { validateSwapTransaction } from "@/lib/validation";

// wagmi tipa el public client con genéricos propios; derivamos el tipo desde el propio
// getPublicClient en vez de importar PublicClient de viem para no chocar generics entre paquetes.
type ResolvedPublicClient = NonNullable<ReturnType<typeof getPublicClient>>;

/* ---------------------------------------------------------------- errores tipados */

type TxKind = "approval" | "swap";

/** Una de nuestras rutas /api respondió con error. */
class ApiStepError extends Error {
  constructor(
    readonly kind: "check-approval" | "requote" | "swap-api",
    readonly status: number | undefined
  ) {
    super(kind);
  }
}
class ReceiptRevertedError extends Error {
  constructor(readonly txKind: TxKind) {
    super("reverted");
  }
}
class ReceiptTimeoutError extends Error {
  constructor(readonly txKind: TxKind) {
    super("receipt-timeout");
  }
}
/** La wallet canceló o reemplazó la transacción (mismo nonce, otra tx). */
class TxReplacedError extends Error {
  constructor(readonly txKind: TxKind) {
    super("replaced");
  }
}
class NetworkChangedError extends Error {}
class AccountChangedError extends Error {}
class DisconnectedError extends Error {}
class GaslessRequoteError extends Error {}
/** fetch() lanzó antes de obtener respuesta: sin conexión. */
class OfflineError extends Error {}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollReceiptWithBackoff(publicClient: ResolvedPublicClient, hash: Hash, txKind: TxKind): Promise<TransactionReceipt> {
  for (const delay of RECEIPT_POLL_BACKOFF_MS) {
    await sleep(delay);
    try {
      return await publicClient.getTransactionReceipt({ hash });
    } catch {
      // Todavía no está indexada por este RPC, o el RPC tuvo un hipo (429, red): seguir.
    }
  }
  throw new ReceiptTimeoutError(txKind);
}

interface ReceiptCallbacks {
  onSlowConfirmation?: () => void;
  /** "Acelerar" en la wallet: la misma tx con otro gas y otro hash. */
  onRepriced?: (hash: Hash) => void;
}

/**
 * waitForTransactionReceipt puede agotar su timeout (o fallar por un hipo del RPC) aunque
 * la tx YA esté confirmada on-chain: un error del cliente NO es un fallo de la
 * transacción. Si eso pasa, reintentamos getTransactionReceipt directo con backoff
 * (2 min + 90 s en total) antes de rendirnos. Solo es un error real si la tx revirtió
 * on-chain, si la wallet la canceló o reemplazó, o si el polling se agota sin nada.
 */
async function waitForReceiptResilient(
  publicClient: ResolvedPublicClient,
  hash: Hash,
  txKind: TxKind,
  { onSlowConfirmation, onRepriced }: ReceiptCallbacks = {}
): Promise<TransactionReceipt> {
  const replaced: { reason: string; hash: Hash } = { reason: "", hash };
  let receipt: TransactionReceipt;
  try {
    receipt = await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: 1,
      timeout: RECEIPT_WAIT_TIMEOUT_MS,
      onReplaced: (replacement: ReplacementReturnType) => {
        replaced.reason = replacement.reason;
        replaced.hash = replacement.transaction.hash;
      },
    });
  } catch {
    onSlowConfirmation?.();
    receipt = await pollReceiptWithBackoff(publicClient, hash, txKind);
  }

  if (replaced.reason === "repriced") onRepriced?.(replaced.hash);
  else if (replaced.reason) throw new TxReplacedError(txKind);
  if (receipt.status === "reverted") throw new ReceiptRevertedError(txKind);
  return receipt;
}

/* ---------------------------------------------------------------- estado */

export type SwapStep =
  | "idle"
  | "switching-network"
  | "checking-approval"
  | "approving"
  | "requoting"
  | "signing-permit"
  /** POST /api/swap en curso: todavía no hay nada que firmar. */
  | "preparing-swap"
  /** La wallet está pidiendo la firma de la transacción del swap. */
  | "signing-swap"
  | "confirming"
  | "success"
  | "error";

/** Fila del stepper: 1 Aprobar, 2 Firmar, 3 Confirmar. */
export type StepRow = "approve" | "sign" | "confirm";

export type SwapErrorKind =
  | "rejected"
  | "check-approval"
  | "requote"
  | "swap-api"
  | "gasless"
  | "reverted"
  | "replaced"
  | "receipt-timeout"
  | "offline"
  | "network-changed"
  | "account-changed"
  | "disconnected"
  | "unknown";

export interface SwapError {
  kind: SwapErrorKind;
  /** Fila del stepper que queda marcada con error. */
  row: StepRow;
  /** HTTP status cuando una ruta /api respondió con error. */
  status?: number;
  /** Para revert y timeout: qué transacción falló. */
  txKind?: TxKind;
  /** true si ya se había enviado alguna transacción on-chain antes del error. */
  txSent: boolean;
}

export type ApprovalStatus = "unknown" | "native" | "not-needed" | "requested" | "sent" | "mined";

export interface SwapState {
  step: SwapStep;
  /** Red en la que corre el swap: el stepper y el explorador la mantienen aunque el wallet cambie. */
  chainId: SupportedChainId | null;
  tokenIn: TokenInfo | null;
  approval: ApprovalStatus;
  /** true si el swap pidió una firma de Permit2 antes de la transacción. */
  usedPermit: boolean;
  /** true mientras esperamos el receipt vía polling manual tras un timeout del wait principal. */
  isSlowConfirmation: boolean;
  approvalTxHash: Hash | null;
  swapTxHash: Hash | null;
  /** Copia de la cotización que se está ejecutando (la fresca, tras re-cotizar). */
  executedQuote: QuoteResponse | null;
  error: SwapError | null;
}

export interface ExecuteSwapArgs {
  chainId: SupportedChainId;
  walletAddress: Address;
  tokenIn: TokenInfo;
  amountBaseUnits: string;
  /** Cotización en pantalla al hacer clic: se muestra hasta que llega la fresca. */
  currentQuote: QuoteResponse;
  /** refetch de useDebouncedQuote: fuerza un re-quote fresco justo antes de firmar/enviar. */
  refetchQuote: () => Promise<{ data?: QuoteResponse; error?: unknown }>;
}

const INITIAL_STATE: SwapState = {
  step: "idle",
  chainId: null,
  tokenIn: null,
  approval: "unknown",
  usedPermit: false,
  isSlowConfirmation: false,
  approvalTxHash: null,
  swapTxHash: null,
  executedQuote: null,
  error: null,
};

export const BUSY_STEPS: readonly SwapStep[] = [
  "switching-network",
  "checking-approval",
  "approving",
  "requoting",
  "signing-permit",
  "preparing-swap",
  "signing-swap",
  "confirming",
];

export function isBusyStep(step: SwapStep): boolean {
  return BUSY_STEPS.includes(step);
}

/** Recorre la cadena de `cause` de viem/wagmi buscando un rechazo del usuario en la wallet. */
function isUserRejection(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && typeof current === "object" && depth < 8; depth++) {
    const e = current as { name?: unknown; code?: unknown; message?: unknown; cause?: unknown };
    if (e.name === "UserRejectedRequestError" || e.code === 4001 || e.code === "ACTION_REJECTED") return true;
    const message = typeof e.message === "string" ? e.message : "";
    if (/user rejected|rejected the request|user denied|request denied/i.test(message)) return true;
    current = e.cause;
  }
  return false;
}

interface JsonApiResponse {
  ok: boolean;
  status: number;
  data: { error?: string; detail?: string; [key: string]: unknown };
}

async function postJson(path: string, body: unknown): Promise<JsonApiResponse> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new OfflineError();
  }
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

function quoteErrorStatus(error: unknown): number | undefined {
  if (error && typeof error === "object" && "status" in error && typeof (error as { status: unknown }).status === "number") {
    return (error as { status: number }).status;
  }
  return undefined;
}

/**
 * Máquina del swap: Aprobar → Firmar → Confirmar. Cada paso deja en el estado lo que la
 * UI necesita para el stepper (fila activa, hashes, si hubo permit) y, si falla, qué fila
 * falló y por qué, sin texto crudo de APIs (la UI lo traduce, ver lib/swap-copy.ts).
 */
export function useSwap() {
  const config = useConfig();
  const [state, setState] = useState<SwapState>(INITIAL_STATE);
  const runningRef = useRef(false);

  const reset = useCallback(() => {
    if (runningRef.current) return;
    setState(INITIAL_STATE);
  }, []);

  const executeSwap = useCallback(
    async ({ chainId, walletAddress, tokenIn, amountBaseUnits, currentQuote, refetchQuote }: ExecuteSwapArgs) => {
      // Un solo swap a la vez: los clics extra mientras corre no hacen nada.
      if (runningRef.current) return null;
      runningRef.current = true;

      const isNativeInput = tokenIn.isNative;
      let row: StepRow = isNativeInput ? "sign" : "approve";
      let txSent = false;

      setState({
        ...INITIAL_STATE,
        step: "switching-network",
        chainId,
        tokenIn,
        approval: isNativeInput ? "native" : "unknown",
        executedQuote: currentQuote,
      });

      // Antes de «Confirmar»: si la wallet cambió de red o de cuenta (o se desconectó), se
      // corta antes del paso siguiente. La cotización y el calldata son de esta cuenta y red.
      const assertSameChain = () => {
        const account = getAccount(config);
        if (account.status !== "connected") throw new DisconnectedError();
        if (account.address?.toLowerCase() !== walletAddress.toLowerCase()) throw new AccountChangedError();
        if (account.chainId !== chainId) throw new NetworkChangedError();
      };

      try {
        await switchChain(config, { chainId });

        if (!isNativeInput) {
          row = "approve";
          setState((s) => ({ ...s, step: "checking-approval" }));
          const approvalRes = await postJson("/api/check-approval", {
            walletAddress,
            token: tokenIn.address,
            amount: amountBaseUnits,
            chainId,
          });
          if (!approvalRes.ok) throw new ApiStepError("check-approval", approvalRes.status);
          assertSameChain();

          if (approvalRes.data.approval) {
            setState((s) => ({ ...s, step: "approving", approval: "requested" }));
            const walletClient = await getWalletClient(config, { chainId, account: walletAddress });
            const approval = approvalRes.data.approval as ApprovalTransaction;
            const approvalHash = await walletClient.sendTransaction({
              to: approval.to as Address,
              data: approval.data as `0x${string}`,
              value: BigInt(approval.value || "0"),
            });
            txSent = true;
            setState((s) => ({ ...s, approvalTxHash: approvalHash, approval: "sent" }));

            const publicClient = getPublicClient(config, { chainId });
            if (!publicClient) throw new Error(`No hay public client configurado para chainId ${chainId}`);
            await waitForReceiptResilient(publicClient, approvalHash, "approval", {
              onSlowConfirmation: () => setState((s) => ({ ...s, isSlowConfirmation: true })),
              onRepriced: (hash) => setState((s) => ({ ...s, approvalTxHash: hash })),
            });
            setState((s) => ({ ...s, isSlowConfirmation: false, approval: "mined" }));
          } else {
            setState((s) => ({ ...s, approval: "not-needed" }));
          }
        }

        // Los quotes expiran en ~30s: nunca ejecutar con uno viejo, siempre re-pedir justo antes.
        // La aprobación ya terminó: un corte desde acá es de la fila "Firmar".
        row = "sign";
        assertSameChain();
        setState((s) => ({ ...s, step: "requoting" }));
        const { data: freshQuote, error: requoteError } = await refetchQuote();
        if (!freshQuote) throw new ApiStepError("requote", quoteErrorStatus(requoteError));
        if (isUniswapXQuote(freshQuote)) throw new GaslessRequoteError();
        setState((s) => ({ ...s, executedQuote: freshQuote }));

        let signature: string | undefined;
        const permitData = (freshQuote as unknown as { permitData?: unknown }).permitData;
        if (isUniswapPermitData(permitData)) {
          assertSameChain();
          setState((s) => ({ ...s, step: "signing-permit", usedPermit: true }));
          const walletClient = await getWalletClient(config, { chainId, account: walletAddress });
          signature = await walletClient.signTypedData(toSignTypedDataParams(permitData));
        }

        assertSameChain();
        setState((s) => ({ ...s, step: "preparing-swap" }));
        const swapRes = await postJson("/api/swap", { quoteResponse: freshQuote, signature });
        if (!swapRes.ok) throw new ApiStepError("swap-api", swapRes.status);
        try {
          validateSwapTransaction(swapRes.data.swap as Record<string, unknown>);
        } catch {
          throw new ApiStepError("swap-api", undefined);
        }

        assertSameChain();
        setState((s) => ({ ...s, step: "signing-swap" }));
        const walletClient = await getWalletClient(config, { chainId, account: walletAddress });
        const swap = swapRes.data.swap as SwapTransaction;
        const swapHash = await walletClient.sendTransaction({
          to: swap.to as Address,
          data: swap.data as `0x${string}`,
          value: BigInt(swap.value || "0"),
        });
        txSent = true;
        row = "confirm";
        setState((s) => ({ ...s, swapTxHash: swapHash, step: "confirming" }));

        // Durante «Confirmar» se sigue consultando la red original aunque el wallet cambie.
        const publicClient = getPublicClient(config, { chainId });
        if (!publicClient) throw new Error(`No hay public client configurado para chainId ${chainId}`);
        await waitForReceiptResilient(publicClient, swapHash, "swap", {
          onSlowConfirmation: () => setState((s) => ({ ...s, isSlowConfirmation: true })),
          onRepriced: (hash) => setState((s) => ({ ...s, swapTxHash: hash })),
        });

        setState((s) => ({ ...s, isSlowConfirmation: false, step: "success" }));
        return swapHash;
      } catch (error) {
        const swapError = classifySwapError(error, row, txSent);
        setState((s) => ({ ...s, step: "error", isSlowConfirmation: false, error: swapError }));
        return null;
      } finally {
        runningRef.current = false;
      }
    },
    [config]
  );

  return { state, executeSwap, reset };
}

function classifySwapError(error: unknown, activeRow: StepRow, txSent: boolean): SwapError {
  if (error instanceof ApiStepError) {
    const row: StepRow = error.kind === "check-approval" ? "approve" : "sign";
    if (error.kind === "requote" && error.status === 0) return { kind: "offline", row, txSent };
    return { kind: error.kind, row, status: error.status, txSent };
  }
  if (error instanceof ReceiptRevertedError) {
    return { kind: "reverted", row: error.txKind === "approval" ? "approve" : "confirm", txKind: error.txKind, txSent };
  }
  if (error instanceof TxReplacedError) {
    return { kind: "replaced", row: error.txKind === "approval" ? "approve" : "confirm", txKind: error.txKind, txSent };
  }
  if (error instanceof ReceiptTimeoutError) {
    return { kind: "receipt-timeout", row: error.txKind === "approval" ? "approve" : "confirm", txKind: error.txKind, txSent };
  }
  if (error instanceof NetworkChangedError) return { kind: "network-changed", row: activeRow, txSent };
  if (error instanceof AccountChangedError) return { kind: "account-changed", row: activeRow, txSent };
  if (error instanceof DisconnectedError) return { kind: "disconnected", row: activeRow, txSent };
  if (error instanceof GaslessRequoteError) return { kind: "gasless", row: "sign", txSent };
  if (error instanceof OfflineError) return { kind: "offline", row: activeRow, txSent };
  if (isUserRejection(error)) return { kind: "rejected", row: activeRow, txSent };
  return { kind: "unknown", row: activeRow, txSent };
}
