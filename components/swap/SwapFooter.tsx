import { ArrowUpRight } from "./icons";

/**
 * Footer de /swap. La línea de TradingView cumple la atribución que pide la licencia de
 * lightweight-charts (aviso + enlace); el logo dentro del gráfico está apagado.
 */
export function SwapFooter() {
  return (
    <footer className="sw-footer">
      <div className="sw-footer__in sw-wrap">
        <p className="sw-footer__disc">
          Oniix Swap es un MVP independiente que usa la Trading API de Uniswap; no está afiliado a Uniswap Labs. No es
          asesoría financiera: cada swap es tu decisión y tu riesgo.
        </p>
        <div className="sw-footer__right">
          <p className="sw-footer__tv">
            Gráfico:{" "}
            <a className="sw-footer__link" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
              TradingView Lightweight Charts™
              <ArrowUpRight size={12} />
              <span className="sw-sr"> (se abre en otra pestaña)</span>
            </a>
            <span className="sw-footer__sep"> · </span>
            <span className="sw-footer__copy">©&nbsp;TradingView,&nbsp;Inc.</span>
          </p>
          <p className="sw-footer__ver sw-micro">v0.1 · mainnet</p>
        </div>
      </div>
    </footer>
  );
}
