"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { QUOTE_DEBOUNCE_MS, QUOTE_REFRESH_INTERVAL_MS } from "@/lib/constants";
import type { QuoteRequestType, QuoteResponse, RoutingPreference } from "@/lib/types/trading-api";
import { useDebouncedValue } from "./useDebouncedValue";

export interface QuoteParams {
  chainId: number;
  swapper: string;
  tokenIn: string;
  tokenOut: string;
  amountBaseUnits: string;
  type: QuoteRequestType;
  slippageTolerance: number;
  routingPreference?: RoutingPreference;
}

interface QuoteApiErrorBody {
  error?: string;
  detail?: string;
  [key: string]: unknown;
}

/**
 * Error de /api/quote. `status` es el HTTP status de la respuesta, o 0 si no hubo respuesta
 * (sin conexión: fetch lanzó). La UI nunca muestra `message` tal cual: lo traduce por status
 * (ver lib/swap-copy.ts).
 */
export class QuoteRequestError extends Error {
  status: number;
  body: QuoteApiErrorBody;

  constructor(status: number, body: QuoteApiErrorBody) {
    super(body.detail ?? body.error ?? `Quote request failed with status ${status}`);
    this.name = "QuoteRequestError";
    this.status = status;
    this.body = body;
  }
}

/** Clave de TanStack Query de una cotización: la misma que usa useDebouncedQuote. */
export function quoteQueryKey(params: QuoteParams) {
  return ["quote", JSON.stringify(params)] as const;
}

export async function fetchQuote(params: QuoteParams): Promise<QuoteResponse> {
  // El body de /api/quote usa el shape de la Trading API (tokenInChainId/tokenOutChainId,
  // amount), que no es 1:1 con QuoteParams (chainId, amountBaseUnits) — mapear a mano acá,
  // NUNCA hacer JSON.stringify(params) directo o el server recibe chainId/amount undefined.
  const requestBody = {
    swapper: params.swapper,
    tokenIn: params.tokenIn,
    tokenOut: params.tokenOut,
    tokenInChainId: params.chainId,
    tokenOutChainId: params.chainId,
    amount: params.amountBaseUnits,
    type: params.type,
    slippageTolerance: params.slippageTolerance,
    ...(params.routingPreference ? { routingPreference: params.routingPreference } : {}),
  };

  let response: Response;
  try {
    response = await fetch("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
  } catch {
    throw new QuoteRequestError(0, { error: "network" });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new QuoteRequestError(response.status, data);
  }
  return data as QuoteResponse;
}

interface QuoteOptions {
  /** Durante un swap (y en el estado confirmado) la cotización no se refresca sola. */
  paused?: boolean;
}

/**
 * Cotiza con debounce al escribir, refresca sola cada ~12s mientras los params sean
 * válidos (refetchInterval de TanStack Query) salvo que esté en pausa, y expone
 * isRefreshing para distinguir los refrescos de fondo de la carga inicial.
 *
 * Mientras corre el debounce (los params cambiaron pero todavía no se pidió nada),
 * `quote` y `error` son null e `isDebouncing` es true: así la UI nunca muestra la
 * cotización de un monto o par anterior.
 */
export function useDebouncedQuote(params: QuoteParams | null, { paused = false }: QuoteOptions = {}) {
  // Serializar a string primero: así el debounce solo resetea su timer cuando el
  // CONTENIDO cambia, no en cada re-render del componente padre (que crea un objeto
  // params nuevo aunque los valores sean iguales).
  const paramsKey = params ? JSON.stringify(params) : null;
  const debouncedKey = useDebouncedValue(paramsKey, QUOTE_DEBOUNCE_MS);
  const isDebouncing = paramsKey !== debouncedKey;
  const debouncedParams = useMemo<QuoteParams | null>(
    () => (debouncedKey ? (JSON.parse(debouncedKey) as QuoteParams) : null),
    [debouncedKey]
  );

  const query = useQuery({
    queryKey: ["quote", debouncedKey],
    queryFn: () => fetchQuote(debouncedParams!),
    enabled: debouncedParams !== null,
    refetchInterval: paused ? false : QUOTE_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: !paused,
    staleTime: 0,
    retry: false,
    // Sin conexión TanStack pausaría la query (ni datos ni error: "Cotizando…" eterno).
    // Con "always" el fetch corre, falla y la UI muestra "Sin conexión".
    networkMode: "always",
  });

  // isFetching sin isLoading = refresco en segundo plano (ya había un quote en pantalla).
  const isRefreshing = !isDebouncing && query.isFetching && !query.isLoading;
  const current = !isDebouncing && paramsKey !== null;

  return {
    quote: current ? (query.data ?? null) : null,
    /** Carga inicial de estos params, incluido el debounce de 400 ms. */
    isLoading: paramsKey !== null && (isDebouncing || query.isLoading),
    isRefreshing,
    isDebouncing,
    error: current ? ((query.error as QuoteRequestError | null) ?? null) : null,
    refetch: query.refetch,
    dataUpdatedAt: query.dataUpdatedAt,
    errorUpdatedAt: query.errorUpdatedAt,
    /** Clave de los params de la cotización en pantalla (cambia con monto, par o slippage). */
    quoteKey: current ? debouncedKey : null,
  };
}
