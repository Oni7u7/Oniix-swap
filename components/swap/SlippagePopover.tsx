"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { MAX_SLIPPAGE_PERCENT, MIN_SLIPPAGE_PERCENT } from "@/lib/constants";
import { formatSlippage, NBSP } from "@/lib/format";
import { Close, Warning } from "./icons";

const PRESETS = [0.1, 0.5, 1] as const;
export const HIGH_SLIPPAGE_PERCENT = 5;

interface SlippagePopoverProps {
  value: number;
  onChange: (value: number) => void;
  /** returnFocus: Esc y la X devuelven el foco al botón; un clic afuera no lo roba. */
  onClose: (returnFocus: boolean) => void;
  /**
   * "1,696.90 USDC"; "loading" mientras llega la cotización nueva sin una anterior del mismo
   * par y monto; null si no hay cotización clásica.
   */
  minReceived: string | "loading" | null;
  triggerRef: RefObject<HTMLButtonElement | null>;
}

/**
 * Popover de slippage (R11): no modal, sin velo, debajo del engranaje. Los cambios se
 * aplican al instante y disparan una cotización nueva.
 */
export function SlippagePopover({ value, onChange, onClose, minReceived, triggerRef }: SlippagePopoverProps) {
  const isPreset = (PRESETS as readonly number[]).includes(value);
  const [custom, setCustom] = useState(isPreset ? "" : String(value));
  const [invalid, setInvalid] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const presetRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Al abrir: foco al preset activo, o al campo si el valor es personalizado.
  useEffect(() => {
    const index = PRESETS.findIndex((p) => p === value);
    if (index >= 0 && custom === "") presetRefs.current[index]?.focus();
    else inputRef.current?.focus();
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [onClose, triggerRef]);

  const applyCustom = (raw: string) => {
    const text = raw.replace(/,/g, ".").replace(/\s+/g, "");
    if (!/^\d*\.?\d{0,2}$/.test(text)) return;
    setCustom(text);
    if (text === "") {
      setInvalid(false);
      return;
    }
    const parsed = Number(text);
    const ok = Number.isFinite(parsed) && parsed >= MIN_SLIPPAGE_PERCENT && parsed <= MAX_SLIPPAGE_PERCENT;
    setInvalid(!ok);
    if (ok) onChange(parsed);
  };

  const high = value >= HIGH_SLIPPAGE_PERCENT;
  const customActive = custom !== "" && !invalid;
  const describedBy = ["slip-hint", high ? "slip-warn" : null].filter(Boolean).join(" ");

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-labelledby="slip-title"
      aria-describedby="slip-help"
      className="sw-slip"
      onBlur={(e) => {
        // Si el foco se va a otro control fuera del popover (Tab), se cierra: nada queda
        // tapado y no vuelve a robar el foco después. Un clic en zona no enfocable no cuenta.
        const next = e.relatedTarget as Node | null;
        if (next && !e.currentTarget.contains(next) && next !== triggerRef.current) onClose(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose(true);
        }
      }}
    >
      <div className="sw-slip__head">
        <h2 id="slip-title" className="sw-slip__title">
          Slippage máximo
        </h2>
        <button type="button" className="sw-close sw-hover" aria-label="Cerrar ajustes de slippage" onClick={() => onClose(true)}>
          <Close size={20} />
        </button>
      </div>
      <p id="slip-help" className="sw-slip__help">
        Cuánto menos de lo cotizado aceptas recibir. Por debajo de ese mínimo, la transacción se revierte.
      </p>

      <div role="group" aria-label="Valores sugeridos" className="sw-slip__presets">
        {PRESETS.map((preset, i) => {
          const pressed = custom === "" && value === preset;
          return (
            <button
              key={preset}
              ref={(el) => {
                presetRefs.current[i] = el;
              }}
              type="button"
              className="sw-preset sw-hover"
              aria-pressed={pressed}
              onClick={() => {
                setCustom("");
                setInvalid(false);
                onChange(preset);
              }}
            >
              {formatSlippage(preset)}
            </button>
          );
        })}
      </div>

      <div className="sw-slip__custom">
        <div>
          <label htmlFor="slip-custom" className="sw-slip__label">
            Personalizado
          </label>
          <span id="slip-hint" className="sw-slip__hint" data-invalid={invalid || undefined}>
            {invalid ? `Escribe un valor entre 0.01 y 50${NBSP}%.` : `Entre 0.01 y 50${NBSP}%`}
          </span>
        </div>
        <div className="sw-slip__inputwrap">
          <input
            ref={inputRef}
            id="slip-custom"
            className="sw-slip__input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={custom}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            data-active={customActive || undefined}
            onChange={(e) => applyCustom(e.target.value)}
          />
          <span className="sw-slip__pct" aria-hidden="true">
            %
          </span>
        </div>
      </div>

      <div role="status">
        {high && (
          <div id="slip-warn" className="sw-notice">
            <span className="sw-notice__icon" aria-hidden="true">
              <Warning size={20} />
            </span>
            <div>
              <p className="sw-notice__title">Slippage alto</p>
              <p className="sw-notice__body">
                Te expone más a ataques sándwich (MEV): un bot puede dejarte cerca del mínimo a recibir.
              </p>
            </div>
          </div>
        )}
      </div>

      <dl className="sw-slip__readout">
        <dt>Mínimo a recibir</dt>
        <dd aria-busy={minReceived === "loading" || undefined}>
          {minReceived === "loading" ? (
            <>
              <span className="sw-skel" style={{ display: "inline-block", width: 96, height: 12 }} aria-hidden="true" />
              <span className="sw-sr">Cotizando…</span>
            </>
          ) : minReceived === null ? (
            <>
              <span aria-hidden="true">—</span>
              <span className="sw-sr">sin cotización</span>
            </>
          ) : (
            minReceived
          )}
        </dd>
      </dl>
    </div>
  );
}
