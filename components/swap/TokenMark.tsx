/**
 * Monograma del token: la primera letra del símbolo en un círculo. No usamos logos de
 * terceros; el símbolo siempre va escrito al lado, así que repetir letra no confunde.
 */
export function TokenMark({ symbol, size = 24, off = false }: { symbol: string; size?: 20 | 24 | 28 | 32; off?: boolean }) {
  const sizeClass = size === 24 ? "" : ` sw-mark--${size}`;
  return (
    <span className={`sw-mark${sizeClass}${off ? " sw-mark--off" : ""}`} aria-hidden="true">
      {symbol.charAt(0).toUpperCase()}
    </span>
  );
}
