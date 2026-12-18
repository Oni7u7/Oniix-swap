"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { formatTokenUnits } from "@/lib/format";
import type { TokenBalance } from "@/lib/hooks/useBalances";
import { useIsPhone } from "@/lib/hooks/useMediaQuery";
import type { TokenInfo } from "@/lib/tokens";
import { Check, Close, Search } from "./icons";
import { TokenMark } from "./TokenMark";

export type PickerSide = "pay" | "receive";

interface TokenPickerProps {
  side: PickerSide | null;
  chainName: string;
  tokens: TokenInfo[];
  selected: TokenInfo;
  other: TokenInfo;
  balanceOf: (token: TokenInfo) => TokenBalance | undefined;
  onSelect: (token: TokenInfo) => void;
  /** Se llama cuando terminó de cerrarse (ya sin animación): el padre devuelve el foco al pill. */
  onClose: () => void;
  reducedMotion: boolean;
}

/**
 * Selector de token propio (R3/R7): diálogo modal en escritorio y hoja inferior en
 * teléfonos, con búsqueda y saldos. Usa <dialog> nativo: foco contenido, Esc y fondo
 * inerte vienen del navegador.
 */
export function TokenPicker({ side, chainName, tokens, selected, other, balanceOf, onSelect, onClose, reducedMotion }: TokenPickerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closingTimer = useRef<number | null>(null);
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState(false);
  const isPhone = useIsPhone();
  const open = side !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Teléfono: foco al título para que el teclado no tape la lista. Escritorio: a la búsqueda.
      (isPhone ? titleRef.current : searchRef.current)?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, isPhone]);

  useEffect(
    () => () => {
      if (closingTimer.current !== null) window.clearTimeout(closingTimer.current);
    },
    []
  );

  const finishClose = () => {
    closingTimer.current = null;
    setClosing(false);
    setQuery("");
    dialogRef.current?.close();
    onClose();
  };

  const requestClose = () => {
    if (closing) return;
    if (reducedMotion) {
      finishClose();
      return;
    }
    setClosing(true);
    closingTimer.current = window.setTimeout(finishClose, 150);
  };

  const pick = (token: TokenInfo) => {
    if (token.address === other.address) return;
    onSelect(token);
    requestClose();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tokens;
    return tokens.filter((t) => t.symbol.toLowerCase().includes(q) || t.name.toLowerCase().includes(q));
  }, [query, tokens]);

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = filtered.find((t) => t.address !== other.address);
    if (first) pick(first);
  };

  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    requestClose();
  };

  const verb = side === "receive" ? "recibes" : "pagas";
  const otherNote = side === "receive" ? "Es el que pagas" : "Es el que recibes";

  return (
    <dialog
      ref={dialogRef}
      className="sw-picker"
      aria-labelledby="tok-title"
      aria-describedby="tok-desc"
      data-closing={closing || undefined}
      onCancel={onCancel}
      onClick={(e) => {
        // Clic en el fondo (fuera de la caja): el target es el propio <dialog>.
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      {open && (
        <>
          <div className="sw-picker__head">
            <div className="sw-picker__bar">
              <h2 id="tok-title" ref={titleRef} tabIndex={-1} className="sw-picker__title">
                {`Elige el token que ${verb}`}
              </h2>
              <button type="button" className="sw-close sw-hover" aria-label="Cerrar" onClick={requestClose}>
                <Close size={20} />
              </button>
            </div>
            <p id="tok-desc" className="sw-picker__desc">
              Tokens verificados en <span className="sw-fg">{chainName}</span>. Cambia de red arriba.
            </p>
          </div>

          <div className="sw-picker__search">
            <label htmlFor="token-search" className="sw-picker__label">
              Buscar token
            </label>
            <div className="sw-picker__field">
              <span className="sw-icon">
                <Search size={20} />
              </span>
              <input
                ref={searchRef}
                id="token-search"
                type="search"
                className="sw-picker__input"
                autoComplete="off"
                spellCheck={false}
                placeholder="Nombre o símbolo, p. ej. USDC"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKeyDown}
              />
            </div>
          </div>

          <ul className="sw-picker__list" aria-label={`Tokens en ${chainName}`}>
            {filtered.map((token) => {
              const isSelected = token.address === selected.address;
              const isDisabled = token.address === other.address;
              return (
                <li key={token.address}>
                  <button
                    type="button"
                    className="sw-tokrow"
                    aria-current={isSelected ? "true" : undefined}
                    aria-disabled={isDisabled ? "true" : undefined}
                    onClick={() => pick(token)}
                  >
                    <TokenMark symbol={token.symbol} size={32} off={isDisabled} />
                    <span className="sw-tokrow__names">
                      <span className="sw-tokrow__sym">
                        {token.symbol}
                        {token.isNative && <span className="sw-tag">Nativo</span>}
                      </span>
                      <span className="sw-tokrow__name">{token.name}</span>
                    </span>
                    {isDisabled ? (
                      <span className="sw-tokrow__note">{otherNote}</span>
                    ) : (
                      <RowBalance token={token} balance={balanceOf(token)} />
                    )}
                    {isSelected ? (
                      <span className="sw-icon sw-fg">
                        <Check size={20} />
                      </span>
                    ) : (
                      <span />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="sw-picker__empty" role="status">
            {filtered.length === 0 ? `Ningún token de ${chainName} coincide con «${query.trim()}».` : ""}
          </p>
        </>
      )}
    </dialog>
  );
}

function RowBalance({ token, balance }: { token: TokenInfo; balance: TokenBalance | undefined }) {
  if (!balance) return <span />;
  if (balance.error) {
    return (
      <span className="sw-tokrow__bal sw-tokrow__bal--zero">
        <span aria-hidden="true">—</span>
        <span className="sw-sr">saldo no disponible</span>
      </span>
    );
  }
  if (balance.raw === null) {
    return <span className="sw-skel" style={{ width: 56, height: 12, justifySelf: "end" }} aria-hidden="true" />;
  }
  return (
    <span className={`sw-tokrow__bal${balance.raw === BigInt(0) ? " sw-tokrow__bal--zero" : ""}`}>
      <span className="sw-sr">Saldo </span>
      {formatTokenUnits(balance.raw, token.decimals, token.symbol, { truncate: true })}
    </span>
  );
}
