"use client";

import { formatTokenUnits } from "@/lib/format";
import type { TokenBalance } from "@/lib/hooks/useBalances";
import { Refresh } from "./icons";
import { TokenMark } from "./TokenMark";

interface BalancesSectionProps {
  chainName: string;
  balances: TokenBalance[];
  isFetching: boolean;
  onRefresh: () => void;
}

/** Saldos de la red activa: tira de 5 celdas en escritorio, lista en teléfonos. */
export function BalancesSection({ chainName, balances, isFetching, onRefresh }: BalancesSectionProps) {
  return (
    <section aria-labelledby="saldos-title" className="sw-saldos">
      <div className="sw-saldos__head">
        <h2 id="saldos-title" className="sw-saldos__title sw-micro">
          Saldos en <span className="sw-fg">{chainName}</span>
        </h2>
        <button type="button" className="sw-refresh" onClick={onRefresh} aria-busy={isFetching || undefined}>
          <Refresh size={14} />
          Actualizar<span className="sw-sr"> saldos</span>
        </button>
      </div>
      <ul className="sw-saldos__list">
        {balances.map(({ token, raw, error }) => (
          <li key={token.address} className="sw-saldo">
            <span className="sw-saldo__tok">
              <TokenMark symbol={token.symbol} size={20} />
              <span className="sw-saldo__sym">{token.symbol}</span>
            </span>
            {error ? (
              <span className="sw-saldo__amt sw-saldo__amt--zero">
                <span aria-hidden="true">—</span>
                <span className="sw-sr">saldo no disponible</span>
              </span>
            ) : raw === null ? (
              <span className="sw-saldo__amt sw-saldo__amt--loading">
                <span className="sw-skel" style={{ width: 56, height: 12 }} aria-hidden="true" />
                <span className="sw-sr">cargando saldo</span>
              </span>
            ) : (
              <span
                className={`sw-saldo__amt${raw === BigInt(0) ? " sw-saldo__amt--zero" : ""}`}
                title={formatTokenUnits(raw, token.decimals, token.symbol, { truncate: true })}
              >
                {formatTokenUnits(raw, token.decimals, token.symbol, { truncate: true })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
