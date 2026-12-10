import { useEffect, useRef, useState } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
} from 'lightweight-charts';
import { formatUsd } from '../../lib/market';

const cssVar = (name, fallback) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const formatTime = (seconds, withTime) =>
  new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }),
  });

/** Trading-style price chart: area or candles, crosshair tooltip, auto-resize. */
export default function PriceChart({ candles, mode, dataKey, intraday, label }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const loadedRef = useRef({ key: null, mode: null, length: 0 });
  const [hover, setHover] = useState(null);

  // Create the chart once.
  useEffect(() => {
    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: cssVar('--muted', '#94a3b8'),
        fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: 'rgba(148, 163, 184, 0.08)' },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Magnet },
      handleScroll: { vertTouchDrag: false },
    });
    chartRef.current = chart;

    chart.subscribeCrosshairMove((param) => {
      const series = seriesRef.current;
      if (!param.time || !param.point || !series) {
        setHover(null);
        return;
      }
      const bar = param.seriesData.get(series);
      if (!bar) {
        setHover(null);
        return;
      }
      setHover({ time: param.time, ...bar });
    });

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      loadedRef.current = { key: null, mode: null, length: 0 };
    };
  }, []);

  // Swap series type when the mode changes.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    if (seriesRef.current) chart.removeSeries(seriesRef.current);
    const up = cssVar('--green', '#34d399');
    const down = cssVar('--danger', '#fb7185');
    const line = cssVar('--primary', '#7c8cff');
    seriesRef.current =
      mode === 'candles'
        ? chart.addSeries(CandlestickSeries, {
            upColor: up,
            downColor: down,
            borderVisible: false,
            wickUpColor: up,
            wickDownColor: down,
          })
        : chart.addSeries(AreaSeries, {
            lineColor: line,
            lineWidth: 2,
            topColor: 'rgba(124, 140, 255, 0.28)',
            bottomColor: 'rgba(124, 140, 255, 0.0)',
            crosshairMarkerRadius: 4,
          });
    seriesRef.current.applyOptions({
      priceFormat: { type: 'custom', formatter: (price) => formatUsd(price), minMove: 0.00001 },
    });
    loadedRef.current = { key: null, mode, length: 0 };
  }, [mode]);

  // Push data: full reload on a new coin/range/mode, incremental update for live ticks.
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;
    const toPoint = (c) => (mode === 'candles' ? c : { time: c.time, value: c.close });
    const loaded = loadedRef.current;

    if (!candles.length) {
      series.setData([]);
      loadedRef.current = { key: dataKey, mode, length: 0 };
      return;
    }
    const sameSeries = loaded.key === dataKey && loaded.mode === mode && loaded.length > 0;
    if (sameSeries && candles.length >= loaded.length && candles.length - loaded.length <= 1) {
      series.update(toPoint(candles[candles.length - 1]));
    } else {
      series.setData(candles.map(toPoint));
      chart.timeScale().fitContent();
    }
    loadedRef.current = { key: dataKey, mode, length: candles.length };
  }, [candles, dataKey, mode]);

  return (
    <div className="price-chart" aria-label={label} role="img">
      <div ref={containerRef} className="price-chart-canvas" />
      {hover && (
        <div className="price-chart-tooltip">
          <span>{formatTime(hover.time, intraday)}</span>
          {mode === 'candles' ? (
            <span className="price-chart-ohlc">
              O <b>{formatUsd(hover.open)}</b> H <b>{formatUsd(hover.high)}</b> L{' '}
              <b>{formatUsd(hover.low)}</b> C <b>{formatUsd(hover.close)}</b>
            </span>
          ) : (
            <b>{formatUsd(hover.value)}</b>
          )}
        </div>
      )}
    </div>
  );
}
