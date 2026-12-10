import { useEffect, useRef, useState } from 'react';
import {
  COINS,
  RANGES,
  fetchBinanceCandles,
  fetchBinanceSparklines,
  fetchBinanceTickers,
  fetchGeckoCandles,
  fetchGeckoTickers,
  openBinanceStream,
} from '../lib/market';

const TICKER_POLL_MS = 30000;
const GECKO_CANDLE_POLL_MS = 60000;

function usePageVisible() {
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  );
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}

/**
 * Live market state for the landing page.
 * status: 'loading' | 'live' | 'delayed' | 'offline'
 */
export default function useMarket(selectedSymbol, rangeKey) {
  const visible = usePageVisible();
  const [source, setSource] = useState(null); // 'binance' | 'gecko' | 'none'
  const [tickers, setTickers] = useState({});
  const [sparklines, setSparklines] = useState({});
  const [candleState, setCandleState] = useState({ key: null, data: [], error: false });
  const [streamState, setStreamState] = useState('connecting');

  const coin = COINS.find((item) => item.symbol === selectedSymbol) || COINS[0];
  const { interval } = RANGES[rangeKey];
  const candleKey = `${coin.pair}:${rangeKey}`;
  const candleKeyRef = useRef(candleKey);
  useEffect(() => {
    candleKeyRef.current = candleKey;
  }, [candleKey]);

  // Pick a data source and keep tickers fresh by polling (the stream, when
  // available, updates them in between).
  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;

    const refresh = async () => {
      try {
        const next = await fetchBinanceTickers();
        if (cancelled) return;
        setTickers((prev) => ({ ...prev, ...next }));
        setSource('binance');
        return;
      } catch {
        // fall through to CoinGecko
      }
      try {
        const next = await fetchGeckoTickers();
        if (cancelled) return;
        setTickers((prev) => ({ ...prev, ...next }));
        setSource('gecko');
      } catch {
        if (!cancelled) setSource((prev) => (prev === 'binance' || prev === 'gecko' ? prev : 'none'));
      }
    };

    refresh();
    fetchBinanceSparklines()
      .then((data) => {
        if (!cancelled) setSparklines(data);
      })
      .catch(() => {});
    const timer = setInterval(refresh, TICKER_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [visible]);

  // Historical candles for the selected coin and range.
  useEffect(() => {
    if (!visible || source === null) return undefined;
    let cancelled = false;
    const key = candleKey;

    const load = async () => {
      let data = null;
      if (source === 'binance') {
        try {
          data = await fetchBinanceCandles(coin, rangeKey);
        } catch {
          data = null;
        }
      }
      if (!data) {
        try {
          data = await fetchGeckoCandles(coin, rangeKey);
        } catch {
          data = null;
        }
      }
      if (cancelled) return;
      setCandleState(
        data && data.length
          ? { key, data, error: false }
          : (prev) => (prev.key === key && prev.data.length ? prev : { key, data: [], error: true }),
      );
    };

    load();
    const timer = source === 'binance' ? null : setInterval(load, GECKO_CANDLE_POLL_MS);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [candleKey, coin, rangeKey, source, visible]);

  // Live stream (Binance only), paused while the tab is hidden.
  useEffect(() => {
    if (!visible || source !== 'binance') return undefined;
    const streamKey = candleKey;
    const close = openBinanceStream({
      chartPair: coin.pair,
      interval,
      onStatus: setStreamState,
      onTicker: (symbol, ticker) =>
        setTickers((prev) => ({ ...prev, [symbol]: { ...prev[symbol], ...ticker } })),
      onCandle: (candle) => {
        if (candleKeyRef.current !== streamKey) return;
        setCandleState((prev) => {
          if (prev.key !== streamKey || !prev.data.length) return prev;
          const last = prev.data[prev.data.length - 1];
          if (candle.time < last.time) return prev;
          const data =
            candle.time === last.time
              ? [...prev.data.slice(0, -1), candle]
              : [...prev.data, candle];
          return { ...prev, data };
        });
      },
    });
    return () => {
      close();
      setStreamState('connecting');
    };
  }, [candleKey, coin.pair, interval, source, visible]);

  let status = 'loading';
  if (source === 'none') status = 'offline';
  else if (source === 'gecko') status = 'delayed';
  else if (source === 'binance') status = streamState === 'live' ? 'live' : 'delayed';

  return {
    coin,
    tickers,
    sparklines,
    candles: candleState.key === candleKey ? candleState.data : [],
    candlesLoading: candleState.key !== candleKey,
    candlesError: candleState.key === candleKey && candleState.error,
    status,
    source,
  };
}
