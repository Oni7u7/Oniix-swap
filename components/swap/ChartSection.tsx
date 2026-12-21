"use client";

import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  LastPriceAnimationMode,
  LineStyle,
  TickMarkType,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPercentChange, formatPrice, NBSP } from "@/lib/format";
import { usePriceCurrent } from "@/lib/hooks/usePriceCurrent";
import { PRICE_TIMEFRAMES, usePriceHistory, type PriceTimeframe } from "@/lib/hooks/usePriceHistory";
import type { TokenInfo } from "@/lib/tokens";
import { ArrowDownRight, ArrowUpRight, SwapHorizontal } from "./icons";
import { TokenMark } from "./TokenMark";

const FG = "#EEEAE2";
const MUTED = "#9B978F";
const LINE = "rgba(238, 234, 226, 0.12)";
const LINE_STRONG = "rgba(238, 234, 226, 0.28)";
const AREA = "rgba(238, 234, 226, 0.06)";

const TAB_SR: Record<PriceTimeframe, string> = { "1H": " (1 hora)", "1D": " (1 día)", "1S": " (1 semana)", "1M": " (1 mes)" };
const PERIOD_SHORT: Record<PriceTimeframe, string> = {
  "1H": "última hora",
  "1D": "últimas 24 h",
  "1S": "últimos 7 días",
  "1M": "últimos 30 días",
};
const PERIOD_LONG: Record<PriceTimeframe, string> = {
  "1H": "la última hora",
  "1D": "las últimas 24 horas",
  "1S": "los últimos 7 días",
  "1M": "los últimos 30 días",
};

/**
 * Precisión del eje según el rango real de la serie: ~100 pasos distinguibles dentro del
 * rango observado. Con ETH converge a 2 decimales; con una stable sube lo necesario para
 * que la variación real se vea (con 0.01 fijo, la línea colapsa a un escalón).
 */
function computePrecision(values: number[]): number {
  if (values.length === 0) return 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const reference = range > 1e-12 ? range : Math.max(Math.abs(max), 1);
  return Math.min(8, Math.max(2, Math.ceil(-Math.log10(reference / 100))));
}

const numberFormats = new Map<string, Intl.NumberFormat>();
function fixed(value: number, decimals: number): string {
  const key = String(decimals);
  let f = numberFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat("es-419", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    numberFormats.set(key, f);
  }
  return f.format(value);
}

const MONTH = new Intl.DateTimeFormat("es-419", { month: "short", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("es-419", { day: "numeric", month: "short", timeZone: "UTC" });
const TIME = new Intl.DateTimeFormat("es-419", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
const clean = (s: string) => s.replace(/\.$/, "");

/**
 * lightweight-charts arma las marcas del eje en UTC. Para que "17 dic" caiga en la
 * medianoche local, cada timestamp se corre por el huso del visitante en ESE momento
 * (respeta el horario de verano) y las etiquetas se formatean en UTC: hora local, 24 h.
 */
function toLocalChartTime(unixSeconds: number): number {
  return unixSeconds - new Date(unixSeconds * 1000).getTimezoneOffset() * 60;
}

/** Decimales mínimos para que las marcas del eje sean exactas y distintas (máx. `cap`). */
function tickDecimals(prices: number[], cap: number): number {
  for (let d = 0; d <= cap; d++) {
    const factor = Math.pow(10, d);
    const exact = prices.every((p) => Math.abs(Math.round(p * factor) - p * factor) < 1e-6);
    if (exact) return d;
  }
  return cap;
}

interface ChartSectionProps {
  token: TokenInfo;
  /** El otro lado del par cuando ninguno es stable (botón "Ver {otro}"). */
  alt: TokenInfo | null;
  onShowAlt: () => void;
}

export function ChartSection({ token, alt, onShowAlt }: ChartSectionProps) {
  const [timeframe, setTimeframe] = useState<PriceTimeframe>("1D");
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const precisionRef = useRef(2);

  const history = usePriceHistory(token.symbol, timeframe);
  const current = usePriceCurrent(token.symbol);
  // La serie termina en el precio actual que se muestra arriba: el número grande, la
  // etiqueta del eje y el % de cambio cuentan la misma historia.
  const points = useMemo(() => {
    const base = history.data ?? [];
    const last = base[base.length - 1];
    if (!last || current.data === undefined || !current.dataUpdatedAt) return base;
    const time = Math.floor(current.dataUpdatedAt / 1000);
    return time > last.time ? [...base, { time, value: current.data }] : base;
  }, [history.data, current.data, current.dataUpdatedAt]);

  const stats = useMemo(() => {
    if (points.length < 2) return null;
    const values = points.map((p) => p.value);
    const first = values[0]!;
    const last = values[values.length - 1]!;
    return {
      first,
      last,
      min: Math.min(...values),
      max: Math.max(...values),
      pct: first === 0 ? null : ((last - first) / first) * 100,
    };
  }, [points]);

  // El chart se crea UNA vez (librería canvas imperativa) y el contenedor vive siempre
  // montado; los estados (cargando, error, sin datos) son capas encima.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const mono =
      getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim() || "ui-monospace, monospace";

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: MUTED,
        fontFamily: mono,
        fontSize: 12,
        attributionLogo: false,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: LINE } },
      rightPriceScale: { borderVisible: false, entireTextOnly: true, scaleMargins: { top: 0.15, bottom: 0.15 } },
      timeScale: {
        borderVisible: true,
        borderColor: LINE,
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
        allowBoldLabels: false,
        tickMarkFormatter: (time: Time, type: TickMarkType) => {
          const date = new Date((time as number) * 1000);
          if (type === TickMarkType.Year) return String(date.getUTCFullYear());
          if (type === TickMarkType.Month) return clean(MONTH.format(date));
          if (type === TickMarkType.DayOfMonth) return clean(DAY_MONTH.format(date));
          return TIME.format(date);
        },
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: LINE_STRONG, style: LineStyle.Dashed, width: 1, labelVisible: false },
        horzLine: { visible: false, labelVisible: false },
      },
      localization: {
        locale: "es-419",
        priceFormatter: (price: number) => fixed(price, precisionRef.current),
        // Eje sin decimales ("3,425") cuando el paso es entero; si el paso es fraccionario
        // (rango chico o stables), los decimales justos para que ninguna marca se repita.
        tickmarksPriceFormatter: (prices: number[]) => {
          const decimals = tickDecimals(prices, precisionRef.current);
          return prices.map((p) => fixed(p, decimals));
        },
      },
      handleScroll: false,
      handleScale: false,
    });
    const series = chart.addSeries(AreaSeries, {
      lineColor: FG,
      lineWidth: 2,
      topColor: AREA,
      bottomColor: AREA,
      priceLineVisible: true,
      priceLineColor: LINE_STRONG,
      priceLineStyle: LineStyle.SparseDotted,
      priceLineWidth: 1,
      lastValueVisible: true,
      lastPriceAnimation: LastPriceAnimationMode.Disabled,
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: "#0A0A0B",
      crosshairMarkerBackgroundColor: FG,
    });
    chartRef.current = chart;
    seriesRef.current = series;
    markersRef.current = createSeriesMarkers(series, []);

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;
    precisionRef.current = computePrecision(points.map((p) => p.value));
    const precision = precisionRef.current;
    series.applyOptions({ priceFormat: { type: "price", precision, minMove: Math.pow(10, -precision) } });
    // Al volver del horario de verano una hora local se repite: el chart exige tiempos
    // estrictamente crecientes, así que una muestra que choca reemplaza a las anteriores.
    const shifted: { time: UTCTimestamp; value: number }[] = [];
    for (const p of points) {
      const time = toLocalChartTime(p.time) as UTCTimestamp;
      while (shifted.length > 0 && shifted[shifted.length - 1]!.time >= time) shifted.pop();
      shifted.push({ time, value: p.value });
    }
    series.setData(shifted);
    const last = shifted[shifted.length - 1];
    markersRef.current?.setMarkers(
      last ? [{ time: last.time, position: "atPriceMiddle", price: last.value, shape: "circle", color: FG, size: 0.5 }] : []
    );
    if (shifted.length > 0) chart.timeScale().fitContent();
  }, [points]);

  const failed = history.isError || current.isError;
  const empty = history.isSuccess && points.length === 0;
  const loadingHistory = history.isLoading;

  const summary =
    stats && !failed
      ? `${token.symbol} en ${PERIOD_LONG[timeframe]}: de US$${formatPrice(stats.first)} a US$${formatPrice(stats.last)}` +
        (stats.pct !== null ? ` (${formatPercentChange(stats.pct).replace(NBSP, " ")})` : "") +
        `. Mínimo US$${formatPrice(stats.min)} y máximo US$${formatPrice(stats.max)}.`
      : undefined;

  return (
    <section aria-labelledby="chart-title" className="sw-chart">
      <div className="sw-chart__head">
        <TokenMark symbol={token.symbol} size={28} />
        <h2 id="chart-title" className="sw-chart__title">
          <span className="sw-sr">Precio de </span>
          {token.symbol}
        </h2>
        <span className="sw-chart__name">{token.name}</span>
        {alt && (
          <button type="button" className="sw-chart__other sw-hover" onClick={onShowAlt}>
            <SwapHorizontal />
            {`Ver ${alt.symbol}`}
            <span className="sw-sr"> en el gráfico</span>
          </button>
        )}
      </div>

      {!failed && (
        <div className="sw-chart__price">
          {current.data !== undefined ? (
            <p className="sw-price">
              <span className="sw-price__cur">US$</span>
              <span className="sw-price__num">{formatPrice(current.data)}</span>
            </p>
          ) : current.isLoading ? (
            <span className="sw-skel" style={{ width: 160, height: 32 }} aria-hidden="true" />
          ) : null}
          {stats && stats.pct !== null && !loadingHistory && (
            <span
              role="img"
              className="sw-change"
              aria-label={`${stats.pct >= 0 ? "Sube" : "Baja"} ${formatPercentChange(Math.abs(stats.pct)).replace(/^\+/, "").replace(NBSP, " ")} en ${PERIOD_LONG[timeframe]}`}
            >
              <span className="sw-change__arrow">{stats.pct >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}</span>
              <span className="sw-change__pct">{formatPercentChange(stats.pct)}</span>
              <span className="sw-change__period">{PERIOD_SHORT[timeframe]}</span>
            </span>
          )}
        </div>
      )}

      <div className="sw-chart__area" role={summary ? "img" : undefined} aria-label={summary}>
        <div ref={containerRef} className="sw-chart__canvas" aria-hidden="true" />
        {loadingHistory && (
          <div className="sw-chart__overlay" aria-hidden="true">
            <span className="sw-skel" />
          </div>
        )}
        {!loadingHistory && failed && (
          <div className="sw-chart__overlay">
            <p className="sw-chart__msg">{`No se pudo cargar el precio de ${token.symbol}. El swap funciona igual.`}</p>
          </div>
        )}
        {!loadingHistory && !failed && empty && (
          <div className="sw-chart__overlay">
            <p className="sw-chart__msg">{`No hay historial de precio de ${token.symbol} para este periodo.`}</p>
          </div>
        )}
      </div>

      <div role="group" aria-label="Periodo del gráfico" className="sw-tabs">
        {PRICE_TIMEFRAMES.map((tf) => (
          <button key={tf} type="button" className="sw-tab" aria-pressed={timeframe === tf} onClick={() => setTimeframe(tf)}>
            {tf}
            <span className="sw-sr">{TAB_SR[tf]}</span>
            {timeframe === tf && <span className="sw-tab__ind" aria-hidden="true" />}
          </button>
        ))}
      </div>

      {!failed && <p className="sw-chart__caption">Precio de referencia de Alchemy. Tu tasa sale de la cotización de Uniswap.</p>}
    </section>
  );
}
