"use client";

import { useCallback, useMemo } from "react";
import { erc20Abi, type Address } from "viem";
import { useAccount, useBalance, useReadContracts } from "wagmi";
import { isSupportedChainId, type SupportedChainId } from "@/lib/chains";
import { getTokensForChain, type TokenInfo } from "@/lib/tokens";

export interface TokenBalance {
  token: TokenInfo;
  /** Saldo en unidades mínimas; null mientras carga o si esa lectura puntual falló (ver `error`). */
  raw: bigint | null;
  error: boolean;
}

export interface UseBalancesResult {
  chainId: SupportedChainId | null;
  isConnected: boolean;
  balances: TokenBalance[];
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  refetch: () => Promise<void>;
  /** Saldo de un token de la red activa (por dirección), o undefined si no está en la tabla. */
  byAddress: (address: string) => TokenBalance | undefined;
}

/**
 * Balances de la red ACTIVA del wallet únicamente (no las 5 redes). Independiente del
 * hot-path de quote/swap a propósito — no comparte debounce/intervalo con
 * useDebouncedQuote, así que no le añade latencia al flujo de swap.
 *
 * La red sale de useAccount() y no de useChainId(): wagmi no sigue al wallet a una red
 * que no está en la config, así que useChainId() puede decir "Ethereum" con el wallet en
 * otra red. Si la red del wallet no está soportada, chainId es null y no se lee nada.
 */
export function useBalances(): UseBalancesResult {
  const { address, isConnected, chainId: accountChainId } = useAccount();
  const chainId: SupportedChainId | null =
    isConnected && accountChainId !== undefined && isSupportedChainId(accountChainId) ? accountChainId : null;

  const tokens = useMemo(() => (chainId ? getTokensForChain(chainId) : []), [chainId]);
  const nativeToken = useMemo(() => tokens.find((t) => t.isNative) ?? null, [tokens]);
  const erc20Tokens = useMemo(() => tokens.filter((t) => !t.isNative), [tokens]);

  const nativeBalanceQuery = useBalance({
    address,
    chainId: chainId ?? undefined,
    query: { enabled: isConnected && chainId !== null },
  });

  // Todos los balanceOf de ERC-20 de la red activa van en UNA sola llamada multicall
  // (useReadContracts agrupa por chainId y usa Multicall3 internamente).
  const erc20Query = useReadContracts({
    contracts:
      chainId && address
        ? erc20Tokens.map((token) => ({
            address: token.address as Address,
            abi: erc20Abi,
            functionName: "balanceOf" as const,
            args: [address] as const,
            chainId,
          }))
        : [],
    query: { enabled: isConnected && chainId !== null && erc20Tokens.length > 0 },
  });

  const balances = useMemo<TokenBalance[]>(() => {
    if (!chainId) return [];
    const list: TokenBalance[] = [];

    if (nativeToken) {
      list.push({
        token: nativeToken,
        raw: nativeBalanceQuery.data?.value ?? null,
        error: nativeBalanceQuery.isError,
      });
    }

    erc20Tokens.forEach((token, i) => {
      const result = erc20Query.data?.[i];
      list.push({
        token,
        raw: result?.status === "success" ? (result.result as bigint) : null,
        error: erc20Query.isError || result?.status === "failure",
      });
    });

    return list;
  }, [chainId, nativeToken, erc20Tokens, nativeBalanceQuery.data, nativeBalanceQuery.isError, erc20Query.data, erc20Query.isError]);

  const isLoading =
    isConnected && chainId !== null && (nativeBalanceQuery.isLoading || (erc20Tokens.length > 0 && erc20Query.isLoading));
  const isFetching = nativeBalanceQuery.isFetching || erc20Query.isFetching;
  const isError = nativeBalanceQuery.isError || erc20Query.isError;

  const { refetch: refetchNative } = nativeBalanceQuery;
  const { refetch: refetchErc20 } = erc20Query;
  const refetch = useCallback(async () => {
    await Promise.allSettled([refetchNative(), refetchErc20()]);
  }, [refetchNative, refetchErc20]);

  const byAddress = useCallback(
    (tokenAddress: string) => balances.find((b) => b.token.address.toLowerCase() === tokenAddress.toLowerCase()),
    [balances]
  );

  return { chainId, isConnected, balances, isLoading, isFetching, isError, refetch, byAddress };
}
