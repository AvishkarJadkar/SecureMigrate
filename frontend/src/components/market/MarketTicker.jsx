import { useEffect, useRef, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { COINS, formatUsd } from '../../lib/market';

function Sparkline({ values, rising }) {
  if (!values || values.length < 2) return <div className="spark spark-empty" />;
  const width = 96;
  const height = 30;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 2 - ((value - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className={`spark ${rising ? 'spark-up' : 'spark-down'}`} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function TickerCard({ coin, ticker, spark, selected, onSelect }) {
  const price = ticker?.price;
  const prevPrice = useRef(price);
  const [flash, setFlash] = useState('');

  useEffect(() => {
    const previous = prevPrice.current;
    prevPrice.current = price;
    if (previous == null || price == null || previous === price) return undefined;
    const timer = setTimeout(() => setFlash(price > previous ? 'flash-up' : 'flash-down'), 0);
    const clear = setTimeout(() => setFlash(''), 700);
    return () => {
      clearTimeout(timer);
      clearTimeout(clear);
    };
  }, [price]);

  const change = ticker?.changePct;
  const rising = (change ?? 0) >= 0;
  const Trend = rising ? TrendingUp : TrendingDown;

  return (
    <button
      type="button"
      className={`ticker-card ${selected ? 'selected' : ''} ${flash}`}
      onClick={() => onSelect(coin.symbol)}
      aria-pressed={selected}
    >
      <div className="ticker-head">
        <span className="ticker-symbol">{coin.symbol}</span>
        <span className="ticker-name">{coin.name}</span>
      </div>
      {ticker ? (
        <>
          <div className="ticker-price">{formatUsd(price)}</div>
          <div className="ticker-foot">
            <span className={`ticker-change ${rising ? 'up' : 'down'}`}>
              <Trend size={13} aria-hidden="true" />
              {rising ? '+' : ''}
              {Number(change).toFixed(2)}%
            </span>
            <Sparkline values={spark} rising={rising} />
          </div>
        </>
      ) : (
        <>
          <div className="skeleton skeleton-price" />
          <div className="skeleton skeleton-line" />
        </>
      )}
    </button>
  );
}

export default function MarketTicker({ tickers, sparklines, selected, onSelect }) {
  return (
    <div className="ticker-row" role="group" aria-label="Choose a coin to chart">
      {COINS.map((coin) => (
        <TickerCard
          key={coin.symbol}
          coin={coin}
          ticker={tickers[coin.symbol]}
          spark={sparklines[coin.symbol]}
          selected={selected === coin.symbol}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
