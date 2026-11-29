export const defaultMarketSymbols = [
  { symbol: "EUR/USD", name: "Euro / US Dollar" },
  { symbol: "GBP/USD", name: "British Pound / US Dollar" },
  { symbol: "XAU/USD", name: "Gold / US Dollar" },
  { symbol: "USD/JPY", name: "US Dollar / Japanese Yen" },
];

const cacheDurationMs = 5 * 60 * 1000;
const searchCacheDurationMs = 60 * 1000;
const calendarCacheDurationMs = 15 * 60 * 1000;
export const marketIntervals = ["1min", "5min", "15min", "1h", "1day"];
export const marketHistorySizes = [60, 120, 250, 500];
const symbolPattern = /^[A-Z0-9._-]{1,15}\/[A-Z0-9._-]{1,15}$/;

export class MarketDataConfigurationError extends Error {}
export class MarketDataProviderError extends Error {}

function parseTimeSeries(symbol, name, payload) {
  if (!payload || !Array.isArray(payload.values)) {
    throw new MarketDataProviderError("Twelve Data returned an invalid time series.");
  }

  const candles = payload.values
    .map((item) => ({
      datetime: typeof item.datetime === "string" ? item.datetime : "",
      open: Number(item.open),
      high: Number(item.high),
      low: Number(item.low),
      close: Number(item.close),
    }))
    .filter((item) => item.datetime
      && Number.isFinite(item.open)
      && Number.isFinite(item.high)
      && Number.isFinite(item.low)
      && Number.isFinite(item.close)
      && item.high >= Math.max(item.open, item.close, item.low)
      && item.low <= Math.min(item.open, item.close, item.high))
    .sort((left, right) => left.datetime.localeCompare(right.datetime));

  if (candles.length < 2 || candles[0].close === 0) {
    throw new MarketDataProviderError("Twelve Data returned too few candles.");
  }

  const first = candles[0];
  const latest = candles[candles.length - 1];
  return {
    symbol,
    name,
    price: latest.close,
    changePct: ((latest.close - first.close) / first.close) * 100,
    candles,
    updatedAt: latest.datetime,
  };
}

export function createMarketDataService({ apiKey, fetchImpl = fetch, now = Date.now }) {
  const cache = new Map();
  const searchCache = new Map();
  let calendarCache;
  let calendarPending;

  async function fetchMarkets(interval, symbols, historySize) {
    const markets = await Promise.all(symbols.map(async ({ symbol, name }) => {
      const params = new URLSearchParams({
        symbol,
        interval,
        outputsize: String(historySize),
        apikey: apiKey,
      });
      const response = await fetchImpl(`https://api.twelvedata.com/time_series?${params}`, {
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        throw new MarketDataProviderError("Twelve Data request failed.");
      }

      const payload = await response.json();
      if (!payload || payload.status === "error") {
        throw new MarketDataProviderError("Twelve Data rejected the market data request.");
      }
      return parseTimeSeries(symbol, name, payload);
    }));

    return {
      source: "Twelve Data",
      interval,
      updatedAt: new Date(now()).toISOString(),
      markets,
    };
  }

  return {
    async getMarkets(interval = "5min", requestedSymbols = defaultMarketSymbols.map((market) => market.symbol), historySize = 60) {
      if (!apiKey) {
        throw new MarketDataConfigurationError("TWELVE_DATA_API_KEY is not configured.");
      }
      if (!marketIntervals.includes(interval)) {
        throw new RangeError("Unsupported market interval.");
      }
      if (!marketHistorySizes.includes(historySize)) {
        throw new RangeError("Unsupported market history size.");
      }

      if (!Array.isArray(requestedSymbols)
        || requestedSymbols.length < 1
        || requestedSymbols.length > 8
        || requestedSymbols.some((symbol) => typeof symbol !== "string" || !symbolPattern.test(symbol))) {
        throw new RangeError("Market symbols must contain between 1 and 8 valid symbols.");
      }

      const symbols = [...new Set(requestedSymbols)].map((symbol) => {
        const knownMarket = defaultMarketSymbols.find((market) => market.symbol === symbol);
        return { symbol, name: knownMarket?.name ?? symbol };
      });
      if (symbols.length !== requestedSymbols.length) {
        throw new RangeError("Market symbols must be unique.");
      }

      const cacheKey = `${interval}:${historySize}:${symbols.map(({ symbol }) => symbol).sort().join(",")}`;
      const cached = cache.get(cacheKey);
      if (cached?.response && now() - cached.cachedAt < cacheDurationMs) return cached.response;
      if (cached?.pending) return cached.pending;

      const pending = fetchMarkets(interval, symbols, historySize)
        .then((result) => {
          cache.set(cacheKey, { response: result, cachedAt: now() });
          return result;
        })
        .finally(() => {
          if (cache.get(cacheKey)?.pending === pending) cache.delete(cacheKey);
        });
      cache.set(cacheKey, { pending });
      return pending;
    },
    hasCachedMarkets(interval, requestedSymbols, historySize) {
      if (!marketIntervals.includes(interval) || !marketHistorySizes.includes(historySize)) return false;
      if (!Array.isArray(requestedSymbols)
        || requestedSymbols.length < 1
        || requestedSymbols.length > 8
        || requestedSymbols.some((symbol) => typeof symbol !== "string" || !symbolPattern.test(symbol))
        || new Set(requestedSymbols).size !== requestedSymbols.length) {
        return false;
      }

      const cacheKey = `${interval}:${historySize}:${[...requestedSymbols].sort().join(",")}`;
      const cached = cache.get(cacheKey);
      return Boolean(cached?.pending || (cached?.response && now() - cached.cachedAt < cacheDurationMs));
    },
    async getEconomicCalendar() {
      if (calendarCache && now() - calendarCache.cachedAt < calendarCacheDurationMs) {
        return calendarCache.events;
      }
      if (calendarPending) return calendarPending;

      calendarPending = (async () => {
        const response = await fetchImpl("https://nfs.faireconomy.media/ff_calendar_thisweek.json", {
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new MarketDataProviderError("Economic calendar request failed.");
        const payload = await response.json();
        if (!Array.isArray(payload)) throw new MarketDataProviderError("Economic calendar returned invalid data.");

        const events = payload
          .filter((item) => item
            && typeof item.title === "string"
            && typeof item.country === "string"
            && typeof item.date === "string"
            && Number.isFinite(Date.parse(item.date))
            && ["Low", "Medium", "High", "Holiday"].includes(item.impact))
          .map((item) => ({
            title: item.title,
            country: item.country,
            date: new Date(item.date).toISOString(),
            impact: item.impact,
            forecast: typeof item.forecast === "string" ? item.forecast : "",
            previous: typeof item.previous === "string" ? item.previous : "",
            actual: typeof item.actual === "string" ? item.actual : "",
          }))
          .sort((left, right) => left.date.localeCompare(right.date));
        calendarCache = { events, cachedAt: now() };
        return events;
      })().finally(() => {
        calendarPending = undefined;
      });
      return calendarPending;
    },
    async searchSymbols(query) {
      if (!apiKey) {
        throw new MarketDataConfigurationError("TWELVE_DATA_API_KEY is not configured.");
      }
      const normalizedQuery = query.trim();
      if (normalizedQuery.length < 2 || normalizedQuery.length > 30) {
        throw new RangeError("Search query must be between 2 and 30 characters.");
      }

      const cached = searchCache.get(normalizedQuery.toLowerCase());
      if (cached && now() - cached.cachedAt < searchCacheDurationMs) return cached.results;

      const params = new URLSearchParams({
        symbol: normalizedQuery,
        outputsize: "10",
        apikey: apiKey,
      });
      const response = await fetchImpl(`https://api.twelvedata.com/symbol_search?${params}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new MarketDataProviderError("Twelve Data symbol search failed.");
      const payload = await response.json();
      if (!payload || payload.status === "error" || !Array.isArray(payload.data)) {
        throw new MarketDataProviderError("Twelve Data rejected the symbol search.");
      }

      const results = payload.data
        .filter((item) => typeof item.symbol === "string" && symbolPattern.test(item.symbol))
        .slice(0, 10)
        .map((item) => ({
          symbol: item.symbol,
          name: typeof item.instrument_name === "string" ? item.instrument_name : item.symbol,
          instrumentType: typeof item.instrument_type === "string" ? item.instrument_type : "",
          exchange: typeof item.exchange === "string" ? item.exchange : "",
        }));
      searchCache.set(normalizedQuery.toLowerCase(), { results, cachedAt: now() });
      return results;
    },
  };
}
