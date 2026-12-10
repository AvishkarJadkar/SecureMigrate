import { Suspense, lazy, useState } from 'react';
import { AreaChart, CandlestickChart, Info } from 'lucide-react';
import useMarket from '../../hooks/useMarket';
import { RANGES, formatCompactUsd, formatUsd } from '../../lib/market';
import MarketTicker from './MarketTicker';
import './market.css';

// The charting library is only fetched when the market section renders.
const PriceChart = lazy(() => import('./PriceChart'));

const STATUS_LABEL = {
  loading: 'Connecting…',
  live: 'Live',
  delayed: 'Delayed',
  offline: 'Offline',
};

export default function MarketSection() {
  const [selected, setSelected] = useState('BTC');
  const [range, setRange] = useState('1D');
  const [mode, setMode] = useState('area');
  const { coin, tickers, sparklines, candles, candlesLoading, candlesError, status, source } =
    useMarket(selected, range);
  const ticker = tickers[coin.symbol];
  const rising = (ticker?.changePct ?? 0) >= 0;

  return (
    <section id="markets" className="landing-section market-section">
      <div className="market-heading">
        <div>
          <div className="eyebrow">Live market</div>
          <h2>The assets post-quantum migration protects.</h2>
          <p className="muted">
            Real prices for the largest ECDSA-secured chains. Pick a coin to chart it.
          </p>
        </div>
        <span className={`market-status market-status-${status}`} role="status">
          <span className="status-dot" />
          {STATUS_LABEL[status]}
          {source === 'gecko' && status !== 'offline' && ' · CoinGecko'}
          {source === 'binance' && ' · Binance'}
        </span>
      </div>

      {status === 'offline' ? (
        <div className="market-offline">
          <Info size={18} />
          <p>
            Market data is unavailable right now (no connection to Binance or CoinGecko).
            The rest of SecureMigrate works without it.
          </p>
        </div>
      ) : (
        <>
          <MarketTicker
            tickers={tickers}
            sparklines={sparklines}
            selected={selected}
            onSelect={setSelected}
          />

          <div className="market-panel">
            <div className="market-panel-head">
              <div className="market-title">
                <h3>
                  {coin.name} <span className="muted">{coin.symbol}/USD</span>
                </h3>
                <div className="market-price-line">
                  <strong>{formatUsd(ticker?.price)}</strong>
                  {ticker && (
                    <span className={`ticker-change ${rising ? 'up' : 'down'}`}>
                      {rising ? '▲ +' : '▼ '}
                      {Number(ticker.changePct).toFixed(2)}% (24h)
                    </span>
                  )}
                </div>
                {ticker && (ticker.high != null || ticker.volume != null) && (
                  <dl className="market-stats">
                    {ticker.high != null && (
                      <div>
                        <dt>24h high</dt>
                        <dd>{formatUsd(ticker.high)}</dd>
                      </div>
                    )}
                    {ticker.low != null && (
                      <div>
                        <dt>24h low</dt>
                        <dd>{formatUsd(ticker.low)}</dd>
                      </div>
                    )}
                    {ticker.volume != null && (
                      <div>
                        <dt>24h volume</dt>
                        <dd>{formatCompactUsd(ticker.volume)}</dd>
                      </div>
                    )}
                  </dl>
                )}
              </div>
              <div className="market-controls">
                <div className="segmented" role="group" aria-label="Time range">
                  {Object.keys(RANGES).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={range === key ? 'active' : ''}
                      onClick={() => setRange(key)}
                      aria-pressed={range === key}
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <div className="segmented" role="group" aria-label="Chart type">
                  <button
                    type="button"
                    className={mode === 'area' ? 'active' : ''}
                    onClick={() => setMode('area')}
                    aria-pressed={mode === 'area'}
                    title="Area chart"
                  >
                    <AreaChart size={15} /> <span className="sr-only">Area</span>
                  </button>
                  <button
                    type="button"
                    className={mode === 'candles' ? 'active' : ''}
                    onClick={() => setMode('candles')}
                    aria-pressed={mode === 'candles'}
                    title="Candlestick chart"
                  >
                    <CandlestickChart size={15} /> <span className="sr-only">Candles</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="market-chart-wrap">
              <Suspense fallback={<div className="price-chart-canvas" />}>
                <PriceChart
                  candles={candles}
                  mode={mode}
                  dataKey={`${coin.symbol}:${range}`}
                  intraday={range === '1D' || range === '1W'}
                  label={`${coin.name} price chart, ${range} range`}
                />
              </Suspense>
              {candlesLoading && <div className="market-chart-overlay">Loading chart…</div>}
              {candlesError && (
                <div className="market-chart-overlay">Chart data unavailable for this range.</div>
              )}
            </div>
          </div>
        </>
      )}

      <p className="market-disclaimer">
        Market data is shown for context only and is not financial advice. The test coins in
        this demo have no monetary value.
      </p>
    </section>
  );
}
