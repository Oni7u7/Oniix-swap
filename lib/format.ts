import { formatUnits, parseUnits } from "viem";

/** Acepta enteros o decimales positivos: "1", "1.5", "0.000001". Rechaza vacío, negativos, notación científica, etc. */
const DECIMAL_AMOUNT_RE = /^\d+(\.\d+)?$/;

export function isValidDecimalAmount(amount: string): boolean {
  if (!DECIMAL_AMOUNT_RE.test(amount)) return false;
  return amount !== "0" && !/^0\.0*$/.test(amount);
}

/**
 * Convierte un monto legible por humanos ("1.5") a unidades mínimas (wei) respetando
 * los decimales del token. Lanza si el monto no es un decimal positivo válido.
 */
export function toBaseUnits(amount: string, decimals: number): string {
  if (!isValidDecimalAmount(amount)) {
    throw new Error(`Invalid decimal amount: "${amount}"`);
  }
  return parseUnits(amount, decimals).toString();
}

/** Convierte unidades mínimas (wei, como string) a un monto legible por humanos. */
export function fromBaseUnits(baseUnits: string, decimals: number): string {
  if (!/^\d+$/.test(baseUnits)) {
    throw new Error(`Invalid base units amount: "${baseUnits}"`);
  }
  return formatUnits(BigInt(baseUnits), decimals);
}

/* --------------------------------------------------------------------------------------
 * Formato de pantalla (es-419, un solo formato para todos los visitantes).
 *
 * Intl es-419 da los dígitos, la coma de miles y el punto decimal ("1,706.29"). Lo demás
 * va a mano porque Intl imprime "USD 1,706.29", "0.5%" y "-0.85": el prefijo "US$", el
 * espacio duro antes de "%" y el signo menos tipográfico (U+2212).
 * ------------------------------------------------------------------------------------ */

const LOCALE = "es-419";
export const NBSP = " ";
const MINUS = "−";

const formatters = new Map<string, Intl.NumberFormat>();
function nf(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE, options);
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Intl.NumberFormat v3 acepta strings como decimales exactos (sin pasar por float). */
type Numeric = number | `${number}`;
function fmt(options: Intl.NumberFormatOptions, value: Numeric): string {
  return nf(options).format(value as number);
}

function decimalsIn(formatted: string): number {
  const dot = formatted.indexOf(".");
  return dot === -1 ? 0 : formatted.length - dot - 1;
}

/** Stables del MVP: se muestran con 2 decimales y no se grafican (su línea es plana). */
export const STABLE_SYMBOLS = ["USDC", "DAI"] as const;

export type TokenKind = "stable" | "eth" | "btc";

export function tokenKind(symbol: string): TokenKind {
  const s = symbol.toUpperCase();
  if ((STABLE_SYMBOLS as readonly string[]).includes(s)) return "stable";
  if (s === "CBBTC" || s === "WBTC") return "btc";
  return "eth"; // ETH, WETH, POL, WPOL
}

export function isStableSymbol(symbol: string): boolean {
  return tokenKind(symbol) === "stable";
}

interface AmountFormatOptions {
  /** "Mínimo a recibir" y "Saldo" se truncan; las estimaciones redondean (half away from zero). */
  truncate?: boolean;
}

/**
 * Monto de un token según su tipo:
 * - USDC, DAI: exactamente 2 decimales ("248.50"); lo menor a 0.01 se muestra "< 0.01".
 * - ETH, WETH, POL, WPOL: hasta 4 decimales, más si hacen falta para 4 cifras significativas,
 *   nunca más de 8 ("0.5", "0.8421", "0.001466").
 * - cbBTC, WBTC: igual pero hasta 6 decimales ("0.00315").
 * - Desde 1,000, al menos 2 decimales.
 * `value` es un decimal exacto en string (p. ej. de formatUnits) o un number.
 */
export function formatTokenAmount(value: string | number, symbol: string, options: AmountFormatOptions = {}): string {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return "—";
  if (numeric === 0) return "0";

  const exact = (typeof value === "number" ? value : value.trim()) as Numeric;
  const roundingMode: Intl.NumberFormatOptions["roundingMode"] = options.truncate ? "trunc" : "halfExpand";
  const kind = tokenKind(symbol);

  if (kind === "stable") {
    if (numeric < 0.01) return "< 0.01";
    return fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2, roundingMode }, exact);
  }

  const floor = "< 0.00000001";
  const maxFraction = kind === "btc" ? 6 : 4;
  let out = fmt(
    {
      minimumFractionDigits: numeric >= 1000 ? 2 : 0,
      maximumFractionDigits: maxFraction,
      maximumSignificantDigits: 4,
      roundingPriority: "morePrecision",
      roundingMode,
    },
    exact
  );
  if (decimalsIn(out) > 8) {
    out = fmt({ maximumFractionDigits: 8, roundingMode }, exact);
  }
  if (/^0(\.0*)?$/.test(out)) return floor;
  return out;
}

/** Monto desde unidades mínimas (bigint), sin pasar por float. */
export function formatTokenUnits(raw: bigint, decimals: number, symbol: string, options: AmountFormatOptions = {}): string {
  return formatTokenAmount(formatUnits(raw, decimals), symbol, options);
}

/** "US$1,706.29"; lo menor a un centavo es "< US$0.01". */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value > 0 && value < 0.01) return "< US$0.01";
  return "US$" + fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, value);
}

/** Variación: "+2.14 %" / "−1.07 %" (signo siempre, espacio duro, U+2212). */
export function formatPercentChange(value: number): string {
  const s = fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always" }, value);
  return s.replace(/^-/, MINUS) + NBSP + "%";
}

/** Slippage: 0 a 2 decimales ("0.5 %", "1 %", "0.05 %"). */
export function formatSlippage(value: number): string {
  return fmt({ maximumFractionDigits: 2 }, value) + NBSP + "%";
}

/** Precio de referencia (USD sin prefijo): 2 decimales; bajo 1, 4 cifras significativas ("0.2000", "0.06009"). */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1) return fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, value);
  if (value === 0) return "0.00";
  return fmt({ minimumSignificantDigits: 4, maximumSignificantDigits: 4 }, value);
}

/** Cifras significativas de un número ya formateado ("0.0326" → 3, "1,705.44" → 6). */
function significantDigits(formatted: string): number {
  return formatted.replace(/[^\d]/g, "").replace(/^0+/, "").length;
}

/** Valor de una tasa con la regla del token en que está expresada, nunca con menos de 4 cifras significativas. */
export function formatRateValue(rate: number, symbol: string): string {
  if (!Number.isFinite(rate) || rate <= 0) return "—";
  if (tokenKind(symbol) === "stable") {
    if (rate >= 100) return fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, rate);
    return fmt({ minimumSignificantDigits: 4, maximumSignificantDigits: 4 }, rate);
  }
  const out = formatTokenAmount(rate, symbol);
  if (out.startsWith("<") || significantDigits(out) >= 4) return out;
  // "1 ETH = 0.5000 WETH", "1 ETH = 0.03260 cbBTC": la tasa nunca baja de 4 cifras significativas.
  return fmt({ minimumSignificantDigits: 4, maximumSignificantDigits: 4 }, rate);
}

/** "1 ETH = 3,410.87 USDC" a partir de dos montos humanos (strings exactos). */
export function formatRate(amountIn: string, amountOut: string, symbolIn: string, symbolOut: string): string {
  const rate = Number(amountOut) / Number(amountIn);
  return `1 ${symbolIn} = ${formatRateValue(rate, symbolOut)} ${symbolOut}`;
}

/** Hash o dirección: "0x" + 4 + "…" + 4 ("0x5e1d…a07b"). */
export function shortHash(hash: string): string {
  if (hash.length <= 12) return hash;
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

/**
 * Normaliza lo que se escribe en un campo de monto: la coma pasa a punto (el teclado
 * decimal de iOS en muchas regiones solo ofrece ","), un "." inicial pasa a "0.", se
 * quitan ceros a la izquierda y se rechaza todo lo que no sea dígitos y un separador, o
 * más decimales de los que tiene el token. Devuelve null si hay que ignorar la tecla.
 */
export function normalizeAmountInput(raw: string, maxDecimals: number): string | null {
  let value = raw.replace(/,/g, ".").replace(/\s+/g, "");
  if (value.startsWith(".")) value = "0" + value;
  if (!/^\d*\.?\d*$/.test(value)) return null;
  const fraction = value.split(".")[1] ?? "";
  if (fraction.length > maxDecimals) return null;
  return value.replace(/^0+(?=\d)/, "");
}
