// Public market data for the landing page. No API keys, no user data:
// Binance public REST + WebSocket first, CoinGecko polling as a fallback.

export const COINS = [
  { symbol: 'BTC', name: 'Bitcoin', pair: 'BTCUSDT', geckoId: 'bitcoin' },
  { symbol: 'ETH', name: 'Ethereum', pair: 'ETHUSDT', geckoId: 'ethereum' },
  { symbol: 'SOL', name: 'Solana', pair: 'SOLUSDT', geckoId: 'solana' },
  { symbol: 'BNB', name: 'BNB', pair: 'BNBUSDT', geckoId: 'binancecoin' },
  { symbol: 'XRP', name: 'XRP', pair: 'XRPUSDT', geckoId: 'ripple' },
  { symbol: 'ADA', name: 'Cardano', pair: 'ADAUSDT', geckoId: 'cardano' },
];

export const RANGES = {
  '1D': { interval: '5m', limit: 288, geckoDays: 1 },
  '1W': { interval: '1h', limit: 168, geckoDays: 7 },
  '1M': { interval: '4h', limit: 180, geckoDays: 30 },
  '1Y': { interval: '1d', limit: 365, geckoDays: 365 },
};

const BINANCE_REST = 'https://api.binance.com/api/v3';
const BINANCE_WS = 'wss://stream.binance.com:9443/stream';
const GECKO_REST = 'https://api.coingecko.com/api/v3';
const REQUEST_TIMEOUT_MS = 8000;

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const coinByPair = new Map(COINS.map((coin) => [coin.pair, coin]));
const coinByGecko = new Map(COINS.map((coin) => [coin.geckoId, coin]));

// ── Binance ────────────────────────────────────────────────────────

export async function fetchBinanceTickers() {
  const symbols = encodeURIComponent(JSON.stringify(COINS.map((coin) => coin.pair)));
  const rows = await getJson(`${BINANCE_REST}/ticker/24hr?symbols=${symbols}`);
  const tickers = {};
  for (const row of rows) {
    const coin = coinByPair.get(row.symbol);
    if (!coin) continue;
    tickers[coin.symbol] = {
      price: Number(row.lastPrice),
      changePct: Number(row.priceChangePercent),
      high: Number(row.highPrice),
      low: Number(row.lowPrice),
      volume: Number(row.quoteVolume),
    };
  }
  return tickers;
}

const toCandle = (row) => ({
  time: Math.floor(row[0] / 1000),
  open: Number(row[1]),
  high: Number(row[2]),
  low: Number(row[3]),
  close: Number(row[4]),
});

export async function fetchBinanceCandles(coin, rangeKey) {
  const { interval, limit } = RANGES[rangeKey];
  const rows = await getJson(
    `${BINANCE_REST}/klines?symbol=${coin.pair}&interval=${interval}&limit=${limit}`,
  );
  return rows.map(toCandle);
}

export async function fetchBinanceSparklines() {
  const entries = await Promise.all(
    COINS.map(async (coin) => {
      const rows = await getJson(`${BINANCE_REST}/klines?symbol=${coin.pair}&interval=1h&limit=24`);
      return [coin.symbol, rows.map((row) => Number(row[4]))];
    }),
  );
  return Object.fromEntries(entries);
}

/**
 * One combined stream: 24h mini-tickers for every coin plus the live candle of
 * the charted coin. Reconnects with exponential backoff until closed.
 */
export function openBinanceStream({ chartPair, interval, onTicker, onCandle, onStatus }) {
  const streams = [
    ...COINS.map((coin) => `${coin.pair.toLowerCase()}@miniTicker`),
    `${chartPair.toLowerCase()}@kline_${interval}`,
  ].join('/');
  let socket = null;
  let closed = false;
  let attempts = 0;
  let retryTimer = null;

  const scheduleRetry = () => {
    attempts += 1;
    onStatus(attempts >= 3 ? 'stream-failed' : 'reconnecting');
    const delay = Math.min(30000, 1000 * 2 ** attempts);
    retryTimer = setTimeout(connect, delay);
  };

  const connect = () => {
    try {
      socket = new WebSocket(`${BINANCE_WS}?streams=${streams}`);
    } catch {
      // e.g. blocked by a content-security policy: back off like a dropped socket.
      socket = null;
      scheduleRetry();
      return;
    }
    socket.onopen = () => {
      attempts = 0;
      onStatus('live');
    };
    socket.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      const data = message?.data;
      if (!data) return;
      if (data.e === '24hrMiniTicker') {
        const coin = coinByPair.get(data.s);
        if (!coin) return;
        const price = Number(data.c);
        const open = Number(data.o);
        onTicker(coin.symbol, {
          price,
          changePct: open ? ((price - open) / open) * 100 : 0,
          high: Number(data.h),
          low: Number(data.l),
          volume: Number(data.q),
        });
      } else if (data.e === 'kline' && data.k) {
        const k = data.k;
        onCandle({
          time: Math.floor(k.t / 1000),
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
        });
      }
    };
    socket.onclose = () => {
      if (closed) return;
      scheduleRetry();
    };
    socket.onerror = () => socket?.close();
  };

  connect();
  return () => {
    closed = true;
    clearTimeout(retryTimer);
    if (socket && socket.readyState <= 1) socket.close();
  };
}

// ── CoinGecko fallback ─────────────────────────────────────────────

export async function fetchGeckoTickers() {
  const ids = COINS.map((coin) => coin.geckoId).join(',');
  const data = await getJson(
    `${GECKO_REST}/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`,
  );
  const tickers = {};
  for (const [id, row] of Object.entries(data)) {
    const coin = coinByGecko.get(id);
    if (!coin || typeof row.usd !== 'number') continue;
    tickers[coin.symbol] = {
      price: row.usd,
      changePct: row.usd_24h_change ?? 0,
      high: null,
      low: null,
      volume: row.usd_24h_vol ?? null,
    };
  }
  return tickers;
}

export async function fetchGeckoCandles(coin, rangeKey) {
  const { geckoDays } = RANGES[rangeKey];
  const rows = await getJson(
    `${GECKO_REST}/coins/${coin.geckoId}/ohlc?vs_currency=usd&days=${geckoDays}`,
  );
  return rows.map(toCandle);
}

// ── Formatting ─────────────────────────────────────────────────────

export function formatUsd(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const digits = value >= 1000 ? 2 : value >= 1 ? 3 : 5;
  return value.toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Math.min(2, digits),
    maximumFractionDigits: digits,
  });
}

export function formatCompactUsd(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 2,
  });
}
