"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useChainId, useSwitchChain } from "wagmi";
import { Logomark } from "@/components/landing/Logomark";
import { CHAIN_METADATA, SUPPORTED_CHAIN_IDS, isSupportedChainId, type SupportedChainId } from "@/lib/chains";
import { Check, ChevronDown } from "./icons";
import { useSwapSession } from "./SwapSession";

/** Nombre de red: en teléfonos "Arbitrum One" se ve "Arbitrum" y " One" queda para lectores. */
function ChainName({ chainId }: { chainId: SupportedChainId }) {
  const { name, shortName } = CHAIN_METADATA[chainId];
  const tail = name.startsWith(shortName) ? name.slice(shortName.length) : "";
  return (
    <span className="sw-hbtn__name">
      {tail ? shortName : name}
      {tail && <span className="sw-hbtn__tail">{tail}</span>}
    </span>
  );
}

export function SwapHeader() {
  const { isBusy } = useSwapSession();
  const configChainId = useChainId();
  const [menuOpen, setMenuOpen] = useState(false);
  const netRef = useRef<HTMLButtonElement>(null);

  return (
    <header className="sw-header">
      <div className="sw-header__in sw-wrap">
        <div className="sw-header__left">
          <Link href="/" className="sw-brand" aria-label="Oniix, inicio">
            <Logomark />
            <span className="sw-brand__word">Oniix</span>
          </Link>
          <span className="sw-header__divider" aria-hidden="true" />
          <span className="sw-header__label sw-micro">Swap</span>
        </div>

        <ConnectButton.Custom>
          {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
            const connected = mounted && !!account && !!chain;
            const walletChainId = connected && chain && !chain.unsupported && isSupportedChainId(chain.id) ? chain.id : null;
            const shownChainId: SupportedChainId | null = connected
              ? walletChainId
              : isSupportedChainId(configChainId)
                ? configChainId
                : null;

            return (
              <div
                className="sw-header__actions"
                aria-hidden={!mounted || undefined}
                style={!mounted ? { opacity: 0, pointerEvents: "none", userSelect: "none" } : undefined}
              >
                <div className="sw-netwrap">
                  <button
                    ref={netRef}
                    type="button"
                    className="sw-hbtn sw-hover"
                    disabled={isBusy}
                    aria-haspopup={connected ? "dialog" : "listbox"}
                    aria-expanded={connected ? undefined : menuOpen}
                    onClick={() => (connected ? openChainModal() : setMenuOpen((o) => !o))}
                  >
                    <span className="sw-hbtn__eyebrow sw-micro">Red</span>
                    {shownChainId ? <ChainName chainId={shownChainId} /> : <span className="sw-hbtn__name">No soportada</span>}
                    <span className="sw-icon">
                      <ChevronDown />
                    </span>
                    <span className="sw-sr">{isBusy ? ", no disponible durante el swap" : ", cambiar de red"}</span>
                  </button>
                  {!connected && menuOpen && (
                    <NetworkMenu
                      current={shownChainId ?? SUPPORTED_CHAIN_IDS[0]}
                      triggerRef={netRef}
                      onClose={(returnFocus) => {
                        setMenuOpen(false);
                        if (returnFocus) netRef.current?.focus();
                      }}
                    />
                  )}
                </div>

                {connected && account ? (
                  <button type="button" className="sw-hbtn sw-hbtn--wallet sw-hover" aria-haspopup="dialog" onClick={openAccountModal}>
                    <span className="sw-sr">Cuenta </span>
                    <span className="sw-hbtn__addr">{account.displayName}</span>
                    <span className="sw-icon">
                      <ChevronDown />
                    </span>
                    <span className="sw-sr">, abrir opciones</span>
                  </button>
                ) : (
                  <button type="button" className="sw-hbtn sw-hbtn--ghost sw-hover" onClick={openConnectModal}>
                    Conectar<span className="sw-hbtn__narrow-tail"> wallet</span>
                  </button>
                )}

              </div>
            );
          }}
        </ConnectButton.Custom>
      </div>
    </header>
  );
}

/**
 * Menú de las 5 redes cuando no hay wallet (RainbowKit solo abre su modal de redes con una
 * wallet conectada). Elegir llama a switchChain de wagmi: sin conexión, wagmi solo cambia
 * su propia red, y tokens, gráfico y explorador la siguen antes de conectar.
 */
function NetworkMenu({
  current,
  triggerRef,
  onClose,
}: {
  current: SupportedChainId;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: (returnFocus: boolean) => void;
}) {
  const { switchChain } = useSwitchChain();
  const [active, setActive] = useState(() => Math.max(0, SUPPORTED_CHAIN_IDS.indexOf(current)));
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    optionRefs.current[active]?.focus();
  }, [active]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (listRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [onClose, triggerRef]);

  const choose = useCallback(
    (chainId: SupportedChainId) => {
      switchChain({ chainId });
      onClose(true);
    },
    [switchChain, onClose]
  );

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const last = SUPPORTED_CHAIN_IDS.length - 1;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i >= last ? 0 : i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? last : i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(last);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(SUPPORTED_CHAIN_IDS[active]!);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose(true);
    } else if (e.key === "Tab") {
      onClose(false);
    }
  };

  return (
    <ul ref={listRef} role="listbox" aria-label="Red" className="sw-netmenu" onKeyDown={onKeyDown}>
      {SUPPORTED_CHAIN_IDS.map((chainId, i) => {
        const selected = chainId === current;
        return (
          <li
            key={chainId}
            ref={(el) => {
              optionRefs.current[i] = el;
            }}
            role="option"
            aria-selected={selected}
            tabIndex={i === active ? 0 : -1}
            className="sw-netmenu__opt"
            onClick={() => choose(chainId)}
          >
            {CHAIN_METADATA[chainId].name}
            <span className="sw-icon sw-fg">{selected && <Check size={20} />}</span>
          </li>
        );
      })}
    </ul>
  );
}
