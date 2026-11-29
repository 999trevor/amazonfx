import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMarketDataService,
  MarketDataConfigurationError,
  MarketDataProviderError,
} from "../src/market-data.js";

function responseFor(payload, ok = true) {
  return {
    ok,
    json: async () => payload,
  };
}

function timeSeriesPayload() {
  return {
    values: [
      { datetime: "2026-01-01 00:10:00", open: "1.20", high: "1.30", low: "1.15", close: "1.25" },
      { datetime: "2026-01-01 00:05:00", open: "1.10", high: "1.25", low: "1.05", close: "1.20" },
      { datetime: "2026-01-01 00:00:00", open: "0.95", high: "1.10", low: "0.90", close: "1.00" },
    ],
  };
}

test("fetches and sorts live five-minute candles for the supported markets", async () => {
  const requests = [];
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return responseFor(timeSeriesPayload());
    },
    now: () => Date.parse("2026-01-01T00:15:00Z"),
  });

  const result = await service.getMarkets();

  assert.equal(requests.length, 4);
  assert.equal(requests[0].searchParams.get("apikey"), "test-key");
  assert.equal(requests[0].searchParams.get("interval"), "5min");
  assert.equal(requests[0].searchParams.get("outputsize"), "60");
  assert.deepEqual(result.markets[0].candles, [
    { datetime: "2026-01-01 00:00:00", open: 0.95, high: 1.1, low: 0.9, close: 1 },
    { datetime: "2026-01-01 00:05:00", open: 1.1, high: 1.25, low: 1.05, close: 1.2 },
    { datetime: "2026-01-01 00:10:00", open: 1.2, high: 1.3, low: 1.15, close: 1.25 },
  ]);
  assert.equal(result.markets[0].price, 1.25);
  assert.equal(result.markets[0].changePct, 25);
  assert.equal(result.markets[2].symbol, "XAU/USD");
  assert.equal(result.interval, "5min");
});

test("fetches and caches each requested interval independently", async () => {
  const requestedIntervals = [];
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestedIntervals.push(new URL(url).searchParams.get("interval"));
      return responseFor(timeSeriesPayload());
    },
  });

  const hourly = await service.getMarkets("1h");
  const hourlyAgain = await service.getMarkets("1h");
  const daily = await service.getMarkets("1day");

  assert.equal(hourly.interval, "1h");
  assert.strictEqual(hourly, hourlyAgain);
  assert.equal(daily.interval, "1day");
  assert.deepEqual(requestedIntervals, ["1h", "1h", "1h", "1h", "1day", "1day", "1day", "1day"]);
});

test("identifies cached market requests so they do not consume provider rate limits", async () => {
  let time = 0;
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => responseFor(timeSeriesPayload()),
    now: () => time,
  });
  const symbols = ["EUR/USD", "GBP/USD"];

  assert.equal(service.hasCachedMarkets("5min", symbols, 60), false);
  const pendingRequest = service.getMarkets("5min", symbols, 60);
  assert.equal(service.hasCachedMarkets("5min", [...symbols].reverse(), 60), true);
  await pendingRequest;
  assert.equal(service.hasCachedMarkets("5min", symbols, 60), true);
  assert.equal(service.hasCachedMarkets("5min", symbols, 120), false);
  assert.equal(service.hasCachedMarkets("10min", symbols, 60), false);

  time += 5 * 60 * 1000;
  assert.equal(service.hasCachedMarkets("5min", symbols, 60), false);
});

test("fetches requested candle history sizes and caches them independently", async () => {
  const requestedSizes = [];
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestedSizes.push(new URL(url).searchParams.get("outputsize"));
      return responseFor(timeSeriesPayload());
    },
  });

  await service.getMarkets("5min", ["EUR/USD"], 120);
  await service.getMarkets("5min", ["EUR/USD"], 120);
  await service.getMarkets("5min", ["EUR/USD"], 250);

  assert.deepEqual(requestedSizes, ["120", "250"]);
  await assert.rejects(service.getMarkets("5min", ["EUR/USD"], 61), RangeError);
});

test("normalizes, sorts, and caches economic calendar events", async () => {
  let requestCount = 0;
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => {
      requestCount += 1;
      return responseFor([
        { title: "Later event", country: "USD", date: "2026-01-02T10:00:00Z", impact: "High", forecast: "2.0%", previous: "1.9%" },
        { title: "Earlier event", country: "EUR", date: "2026-01-01T10:00:00Z", impact: "Medium", actual: "1.2%" },
        { title: "Invalid event", country: "USD", date: "not a date", impact: "High" },
      ]);
    },
    now: () => Date.parse("2026-01-01T00:00:00Z"),
  });

  const events = await service.getEconomicCalendar();
  const cachedEvents = await service.getEconomicCalendar();

  assert.strictEqual(events, cachedEvents);
  assert.equal(requestCount, 1);
  assert.deepEqual(events.map((event) => event.title), ["Earlier event", "Later event"]);
  assert.equal(events[0].actual, "1.2%");
  assert.equal(events[1].date, "2026-01-02T10:00:00.000Z");
});

test("fetches only the requested watchlist symbols", async () => {
  const requestedSymbols = [];
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requestedSymbols.push(new URL(url).searchParams.get("symbol"));
      return responseFor(timeSeriesPayload());
    },
  });

  const result = await service.getMarkets("5min", ["BTC/USD", "EUR/USD"]);

  assert.deepEqual(requestedSymbols, ["BTC/USD", "EUR/USD"]);
  assert.deepEqual(result.markets.map((market) => market.symbol), ["BTC/USD", "EUR/USD"]);
  assert.equal(result.markets[0].name, "BTC/USD");
});

test("searches Twelve Data symbols and caches identical search queries", async () => {
  const requests = [];
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return responseFor({
        data: [
          { symbol: "EUR/USD", instrument_name: "Euro / US Dollar", instrument_type: "Forex", exchange: "FX" },
          { symbol: "BTC/USD", instrument_name: "Bitcoin / US Dollar", instrument_type: "Cryptocurrency", exchange: "Crypto" },
          { symbol: "AAPL", instrument_name: "Apple Inc.", instrument_type: "Common Stock" },
        ],
      });
    },
  });

  const first = await service.searchSymbols(" eur ");
  const cached = await service.searchSymbols("eur");

  assert.strictEqual(first, cached);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].pathname, "/symbol_search");
  assert.equal(requests[0].searchParams.get("symbol"), "eur");
  assert.deepEqual(first.map((item) => item.symbol), ["EUR/USD", "BTC/USD"]);
});

test("shares concurrent requests and serves cached market data", async () => {
  let requestCount = 0;
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => {
      requestCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return responseFor(timeSeriesPayload());
    },
  });

  const [first, second] = await Promise.all([service.getMarkets(), service.getMarkets()]);
  const cached = await service.getMarkets();

  assert.strictEqual(first, second);
  assert.strictEqual(first, cached);
  assert.equal(requestCount, 4);
});

test("refreshes the cache after five minutes", async () => {
  let requestCount = 0;
  let time = 0;
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => {
      requestCount += 1;
      return responseFor(timeSeriesPayload());
    },
    now: () => time,
  });

  await service.getMarkets();
  time += 5 * 60 * 1000;
  await service.getMarkets();

  assert.equal(requestCount, 8);
});

test("reports missing credentials without contacting the provider", async () => {
  const service = createMarketDataService({
    apiKey: "",
    fetchImpl: async () => {
      assert.fail("Provider should not be called without an API key.");
    },
  });

  await assert.rejects(service.getMarkets(), MarketDataConfigurationError);
});

test("rejects intervals outside the supported chart choices", async () => {
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => {
      assert.fail("Provider should not be called for an unsupported interval.");
    },
  });

  await assert.rejects(service.getMarkets("10min"), RangeError);
});

test("does not cache failed provider responses", async () => {
  let requestCount = 0;
  const service = createMarketDataService({
    apiKey: "test-key",
    fetchImpl: async () => {
      requestCount += 1;
      return responseFor({ status: "error", message: "Invalid API key" });
    },
  });

  await assert.rejects(service.getMarkets(), MarketDataProviderError);
  await assert.rejects(service.getMarkets(), MarketDataProviderError);
  assert.equal(requestCount, 8);
});
