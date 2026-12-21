import { CHAIN_METADATA, getExplorerTxUrl, type SupportedChainId } from "./chains";
import { shortHash } from "./format";
import type { StepRow, SwapError, SwapState } from "./hooks/useSwap";

/* --------------------------------------------------------------------------------------
 * Textos de error y del stepper. El texto crudo de las APIs nunca llega a la UI: cada
 * caso tiene su frase en español y, si hubo respuesta HTTP, el código queda visible como
 * línea "Código HTTP · {status}".
 * ------------------------------------------------------------------------------------ */

export interface QuoteErrorCopy {
  title: string;
  body: string;
  /** HTTP status visible; ausente si no hubo respuesta (sin conexión). */
  status?: number;
}

/** Error de /api/quote por status (0 = sin respuesta). */
export function quoteErrorCopy(status: number): QuoteErrorCopy {
  const title = "No se pudo cotizar";
  if (status === 0) return { title, body: "Sin conexión. Revisa tu internet." };
  if (status === 404) return { title, body: "No hay ruta para este par y monto. Prueba otro monto o token.", status };
  if (status === 429) {
    return {
      title,
      body: "Demasiadas cotizaciones seguidas. Espera unos segundos: la cotización se reintenta sola cada 12 s.",
      status,
    };
  }
  if (status >= 500) return { title, body: "Uniswap no respondió. Se reintenta cada 12 s.", status };
  return { title, body: "Uniswap no aceptó estos datos. Revisa el monto.", status };
}

interface SwapErrorCopy {
  sub: string;
  status?: number;
}

function noTxSuffix(error: SwapError): string {
  return error.txSent ? " No se envió la transacción del swap." : " No se envió ninguna transacción.";
}

export function swapErrorCopy(
  error: SwapError,
  ctx: { chainId: SupportedChainId; tokenInSymbol: string; approvalMined?: boolean }
): SwapErrorCopy {
  const { name: chain, explorerName: explorer } = CHAIN_METADATA[ctx.chainId];
  const sym = ctx.tokenInSymbol;
  // Si la aprobación ya quedó minada, reintentar no la vuelve a pedir.
  const approvalNote = ctx.approvalMined ? ` Tu aprobación de ${sym} sigue siendo válida.` : "";
  switch (error.kind) {
    case "rejected":
      return { sub: "Cancelaste la firma en tu wallet." + (error.txSent ? "" : " No se envió ninguna transacción.") };
    case "check-approval":
      return { sub: `No se pudo revisar el permiso de ${sym}. No se envió ninguna transacción.`, status: error.status };
    case "requote": {
      const copy = quoteErrorCopy(error.status ?? 500);
      return { sub: copy.body, status: copy.status };
    }
    case "swap-api":
      return { sub: "Uniswap rechazó el swap." + noTxSuffix(error), status: error.status };
    case "gasless":
      return { sub: "La cotización nueva es una ruta gasless (UniswapX), que esta versión todavía no ejecuta." + noTxSuffix(error) };
    case "reverted":
      return { sub: `La transacción revirtió en ${chain}. Revisa el detalle en ${explorer}.` };
    case "replaced":
      return {
        sub:
          error.txKind === "approval"
            ? `La aprobación se canceló o se reemplazó desde tu wallet: ${sym} sigue sin permiso.`
            : "La transacción del swap se canceló o se reemplazó desde tu wallet: el swap no se hizo.",
      };
    case "receipt-timeout":
      return {
        sub:
          error.txKind === "approval"
            ? `No llegó la confirmación de la aprobación a tiempo. Revísala en ${explorer}: si ya está confirmada, reintenta sin aprobar de nuevo.`
            : `No llegó la confirmación a tiempo. Puede que el swap ya esté confirmado: revísalo en ${explorer} antes de reintentar.`,
      };
    case "offline":
      return { sub: "Sin conexión. Revisa tu internet." + noTxSuffix(error) };
    case "network-changed":
      return { sub: `Cambiaste de red en tu wallet durante el swap. Vuelve a ${chain} y reintenta.` + noTxSuffix(error) + approvalNote };
    case "account-changed":
      return { sub: "Cambiaste de cuenta en tu wallet durante el swap. Vuelve a la cuenta inicial y reintenta." + noTxSuffix(error) + approvalNote };
    case "disconnected":
      return { sub: "Tu wallet se desconectó durante el swap. Conéctala y reintenta." + noTxSuffix(error) + approvalNote };
    default:
      return { sub: "Ocurrió un error inesperado. Revisa tu wallet antes de reintentar." };
  }
}

/* ---------------------------------------------------------------- stepper */

export type RowState = "pending" | "active" | "done" | "skipped" | "error";

export interface StepperRowModel {
  key: StepRow;
  title: string;
  state: RowState;
  /** Sub-etiqueta; `hash` va en mono después del texto. */
  sub?: { text: string; hash?: string };
  /** Líneas extra en gris debajo de la sub-etiqueta. */
  extra: string[];
  status?: number;
  link?: { href: string; label: string };
}

export interface StepperModel {
  chainName: string;
  progress: { kind: "step"; n: 1 | 2 | 3 } | { kind: "confirmed" } | { kind: "stopped" };
  rows: [StepperRowModel, StepperRowModel, StepperRowModel];
  /** Frase para la región aria-live del panel. */
  live: string;
}

const SLOW_LINE = "El RPC tarda en responder. Puede que la transacción ya esté confirmada: seguimos revisando.";

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function buildStepper(state: SwapState, tokenOutSymbol: string): StepperModel | null {
  const { step, chainId, tokenIn, error } = state;
  if (step === "idle" || chainId === null || tokenIn === null) return null;

  const { name: chain, explorerName: explorer } = CHAIN_METADATA[chainId];
  const sym = tokenIn.symbol;
  const done = step === "success";
  const errorRow = step === "error" ? (error?.row ?? null) : null;
  const errorCopy =
    step === "error" && error
      ? swapErrorCopy(error, { chainId, tokenInSymbol: sym, approvalMined: state.approval === "mined" })
      : null;

  const approvalLink = state.approvalTxHash
    ? { href: getExplorerTxUrl(chainId, state.approvalTxHash), label: `Ver aprobación en ${explorer}` }
    : undefined;
  const swapLink = state.swapTxHash
    ? { href: getExplorerTxUrl(chainId, state.swapTxHash), label: `Ver swap en ${explorer}` }
    : undefined;

  const errorRowModel = (key: StepRow, title: string, link?: StepperRowModel["link"]): StepperRowModel => ({
    key,
    title,
    state: "error",
    sub: { text: errorCopy?.sub ?? "" },
    extra: [],
    status: errorCopy?.status,
    // Si esa fila ya mandó una transacción, el enlace queda: puede confirmarse igual.
    link,
  });

  // ---- Fila 1: Aprobar
  let approve: StepperRowModel;
  const tense = done ? "No hizo falta" : "No hace falta";
  if (tokenIn.isNative) {
    approve = { key: "approve", title: "Aprobar", state: "skipped", sub: { text: `${tense}: ${sym} es el token nativo.` }, extra: [] };
  } else if (errorRow === "approve") {
    approve = errorRowModel("approve", "Aprobar", approvalLink);
  } else if (state.approval === "mined") {
    approve = { key: "approve", title: "Aprobar", state: "done", sub: { text: `${sym} aprobado.` }, extra: [], link: approvalLink };
  } else if (state.approval === "not-needed") {
    approve = { key: "approve", title: "Aprobar", state: "skipped", sub: { text: `${tense}: ${sym} ya tenía permiso.` }, extra: [] };
  } else if (step === "switching-network") {
    approve = { key: "approve", title: "Aprobar", state: "active", sub: { text: "Comprobando la red…" }, extra: [] };
  } else if (step === "checking-approval") {
    approve = { key: "approve", title: "Aprobar", state: "active", sub: { text: `Revisando si ${sym} ya tiene permiso…` }, extra: [] };
  } else if (step === "approving") {
    approve = state.approvalTxHash
      ? {
          key: "approve",
          title: "Aprobar",
          state: "active",
          sub: { text: `Esperando la confirmación de la aprobación en ${chain}…` },
          extra: [],
          link: approvalLink,
        }
      : { key: "approve", title: "Aprobar", state: "active", sub: { text: `Aprueba el uso de ${sym} en tu wallet.` }, extra: [] };
  } else {
    approve = { key: "approve", title: "Aprobar", state: "pending", extra: [] };
  }

  // ---- Fila 2: Firmar
  let sign: StepperRowModel;
  if (errorRow === "sign") {
    sign = errorRowModel("sign", "Firmar");
  } else if (step === "confirming" || done || errorRow === "confirm") {
    sign = { key: "sign", title: "Firmar", state: "done", sub: { text: "Firmado en tu wallet." }, extra: [] };
  } else if (step === "switching-network" && tokenIn.isNative) {
    sign = { key: "sign", title: "Firmar", state: "active", sub: { text: "Comprobando la red…" }, extra: [] };
  } else if (step === "requoting") {
    sign = { key: "sign", title: "Firmar", state: "active", sub: { text: "Actualizando la cotización…" }, extra: [] };
  } else if (step === "signing-permit") {
    sign = { key: "sign", title: "Firmar", state: "active", sub: { text: `Firma 1 de 2: permiso de Permit2 para ${sym}.` }, extra: [] };
  } else if (step === "preparing-swap") {
    sign = { key: "sign", title: "Firmar", state: "active", sub: { text: "Preparando el swap…" }, extra: [] };
  } else if (step === "signing-swap") {
    sign = {
      key: "sign",
      title: "Firmar",
      state: "active",
      sub: { text: state.usedPermit ? "Firma 2 de 2: firma el swap en tu wallet." : "Firma el swap en tu wallet." },
      extra: [],
    };
  } else {
    sign = { key: "sign", title: "Firmar", state: "pending", extra: [] };
  }

  // ---- Fila 3: Confirmar
  let confirm: StepperRowModel;
  if (errorRow === "confirm") {
    confirm = errorRowModel("confirm", "Confirmar", swapLink);
  } else if (done) {
    confirm = {
      key: "confirm",
      title: "Confirmar",
      state: "done",
      sub: { text: `Confirmado en ${chain} · `, hash: state.swapTxHash ? shortHash(state.swapTxHash) : undefined },
      extra: [`El monto exacto de ${tokenOutSymbol} recibido aparece en ${explorer}.`],
    };
  } else if (step === "confirming") {
    confirm = {
      key: "confirm",
      title: "Confirmar",
      state: "active",
      sub: { text: `Esperando la confirmación en ${chain}…` },
      extra: [],
      link: swapLink,
    };
  } else {
    confirm = { key: "confirm", title: "Confirmar", state: "pending", extra: [] };
  }

  const rows: [StepperRowModel, StepperRowModel, StepperRowModel] = [approve, sign, confirm];

  if (state.isSlowConfirmation) {
    const active = rows.find((r) => r.state === "active");
    if (active) active.extra = [...active.extra, SLOW_LINE];
  }

  let progress: StepperModel["progress"];
  if (done) progress = { kind: "confirmed" };
  else if (step === "error") progress = { kind: "stopped" };
  else {
    const index = rows.findIndex((r) => r.state === "active");
    progress = { kind: "step", n: (index === -1 ? 1 : index + 1) as 1 | 2 | 3 };
  }

  let live: string;
  if (done) live = `Swap confirmado en ${chain}.`;
  else {
    const current = rows.find((r) => r.state === "active" || r.state === "error");
    live = current?.sub ? `${current.title}: ${lowerFirst(current.sub.text)}` : "";
  }

  return { chainName: chain, progress, rows, live };
}
