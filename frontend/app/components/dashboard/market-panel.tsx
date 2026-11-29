import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { API_URL } from "../../lib/api";
import { markets, type Candle, type LiveMarket } from "../../data/markets";
import { Icon } from "../ui/icon";

type MarketResponse = {
  markets: LiveMarket[];
  updatedAt: string;
  source: string;
  interval: string;
};

type MarketSearchResult = {
  symbol: string;
  name: string;
  instrumentType: string;
  exchange: string;
};

type PriceAlert = {
  id: string;
  symbol: string;
  direction: "above" | "below";
  target: number;
  baselinePrice: number;
  triggeredAt?: string;
};

const watchlistStorageKey = "amazonfx.market.watchlist";
const alertsStorageKey = "amazonfx.market.alerts";
const maximumWatchlistSize = 8;

const chartIntervals = [
  { value: "1min", label: "1m" },
  { value: "5min", label: "5m" },
  { value: "15min", label: "15m" },
  { value: "1h", label: "1H" },
  { value: "1day", label: "1D" },
] as const;

function readStorage<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function isMarketList(value: unknown): value is typeof markets {
  if (!Array.isArray(value) || value.length === 0 || value.length > maximumWatchlistSize) return false;
  const symbols = new Set<string>();
  return value.every((item) => {
    if (!item
      || typeof item.symbol !== "string"
      || !/^[A-Z0-9._-]{1,15}\/[A-Z0-9._-]{1,15}$/.test(item.symbol)
      || typeof item.name !== "string"
      || symbols.has(item.symbol)) return false;
    symbols.add(item.symbol);
    return true;
  });
}

function isAlertList(value: unknown): value is PriceAlert[] {
  return Array.isArray(value) && value.every((item) => item
    && typeof item.id === "string"
    && typeof item.symbol === "string"
    && (item.direction === "above" || item.direction === "below")
    && Number.isFinite(item.target)
    && Number.isFinite(item.baselinePrice)
    && (item.triggeredAt === undefined || typeof item.triggeredAt === "string"));
}

function movingAverage(values: number[], period: number): Array<number | null> {
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    const window = values.slice(index + 1 - period, index + 1);
    return window.reduce((sum, value) => sum + value, 0) / period;
  });
}

function relativeStrengthIndex(values: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length <= period) return result;

  let averageGain = 0;
  let averageLoss = 0;
  for (let index = 1; index <= period; index += 1) {
    const difference = values[index] - values[index - 1];
    if (difference > 0) averageGain += difference;
    else averageLoss -= difference;
  }
  averageGain /= period;
  averageLoss /= period;

  for (let index = period; index < values.length; index += 1) {
    if (index > period) {
      const difference = values[index] - values[index - 1];
      averageGain = (averageGain * (period - 1) + Math.max(difference, 0)) / period;
      averageLoss = (averageLoss * (period - 1) + Math.max(-difference, 0)) / period;
    }
    if (averageLoss === 0) result[index] = averageGain === 0 ? 50 : 100;
    else result[index] = 100 - 100 / (1 + averageGain / averageLoss);
  }
  return result;
}

function pointsFor(values: number[], width: number, height: number, padding = 2) {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  return values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = padding + ((max - value) / spread) * (height - padding * 2);
    return `${x},${y}`;
  }).join(" ");
}

function Sparkline({ market }: { market: LiveMarket }) {
  const up = market.changePct >= 0;
  const closes = market.candles.map((candle) => candle.close);
  return (
    <svg className="sparkline" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pointsFor(closes, 100, 40)} fill="none" stroke={up ? "#41a884" : "#df7878"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function formatPriceValue(symbol: string, value: number) {
  const digits = symbol === "XAU/USD" ? 2 : symbol === "USD/JPY" ? 3 : 5;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function CandleChart({
  market,
  interval,
  showSma9,
  showSma21,
  showRsi,
  visibleCount,
  setVisibleCount,
  hoverIndex,
  setHoverIndex,
  panOffset,
  setPanOffset,
  setShowSma9,
  setShowSma21,
  setShowRsi,
  toggleFullscreen,
  isFullscreen,
}: {
  market: LiveMarket;
  interval: string;
  showSma9: boolean;
  showSma21: boolean;
  showRsi: boolean;
  visibleCount: number;
  setVisibleCount: (count: number) => void;
  hoverIndex: number | null;
  setHoverIndex: (index: number | null) => void;
  panOffset: number;
  setPanOffset: (offset: number) => void;
  setShowSma9: (show: boolean) => void;
  setShowSma21: (show: boolean) => void;
  setShowRsi: (show: boolean) => void;
  toggleFullscreen: () => void;
  isFullscreen: boolean;
}) {
  const chartWidth = 720;
  const viewWidth = 780;
  const chartHeight = 140;
  const padding = 8;
  const end = Math.max(0, market.candles.length - panOffset);
  const start = Math.max(0, end - visibleCount);
  const candles = market.candles.slice(start, end);
  const closes = candles.map((candle) => candle.close);
  const sma9 = movingAverage(closes, 9);
  const sma21 = movingAverage(closes, 21);
  const min = Math.min(...candles.map((candle) => candle.low), ...(showSma9 ? sma9.filter((value): value is number => value !== null) : []), ...(showSma21 ? sma21.filter((value): value is number => value !== null) : []));
  const max = Math.max(...candles.map((candle) => candle.high), ...(showSma9 ? sma9.filter((value): value is number => value !== null) : []), ...(showSma21 ? sma21.filter((value): value is number => value !== null) : []));
  const spread = max - min || Math.abs(max) * 0.001 || 1;
  const yFor = (price: number) => padding + ((max - price) / spread) * (chartHeight - padding * 2);
  const candleWidth = Math.max(1, Math.min(12, (chartWidth / candles.length) * 0.58));
  const rsi = relativeStrengthIndex(closes);
  const dragStart = useRef<{ x: number; offset: number } | null>(null);
  const priceTicks = Array.from({ length: 5 }, (_, index) => max - (spread * index) / 4);

  function moveCrosshair(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = Math.max(0, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * (viewWidth / chartWidth)));
    const index = Math.min(candles.length - 1, Math.floor(relativeX * candles.length));
    setHoverIndex(start + index);
    if (dragStart.current) {
      const candleDelta = Math.round(((dragStart.current.x - event.clientX) / bounds.width) * (viewWidth / chartWidth) * candles.length);
      setPanOffset(Math.max(0, Math.min(market.candles.length - visibleCount, dragStart.current.offset + candleDelta)));
    }
  }

  const activeCandle = hoverIndex === null ? null : market.candles[hoverIndex];
  const visibleRsi = rsi.map((value, index) => value === null
    ? null
    : `${((index + 0.5) / candles.length) * chartWidth},${45 - value * 0.4}`)
    .filter((point): point is string => point !== null)
    .join(" ");

  return (
    <>
      <div className="chart-symbol-header">
        <div className="chart-instrument">
          <strong>{market.symbol}</strong>
          <span>{market.name}</span>
        </div>
        <div className="chart-header-market-data">
          <span className="chart-data-status"><span aria-hidden="true" />LIVE</span>
          <span className="chart-live-quote">{formatPrice(market)} <span className={market.changePct >= 0 ? "positive" : "negative"}>{market.changePct >= 0 ? "+" : ""}{market.changePct.toFixed(2)}%</span></span>
        </div>
      </div>
      <div className="chart-toolbar">
        <span className="chart-timeframe-label">{interval}</span>
        <div className="chart-indicators" role="group" aria-label="Chart indicators">
          <label><input type="checkbox" checked={showSma9} onChange={(event) => setShowSma9(event.target.checked)} /> SMA 9</label>
          <label><input type="checkbox" checked={showSma21} onChange={(event) => setShowSma21(event.target.checked)} /> SMA 21</label>
          <label><input type="checkbox" checked={showRsi} onChange={(event) => setShowRsi(event.target.checked)} /> RSI 14</label>
        </div>
        <div className="chart-zoom-controls" aria-label="Chart zoom">
          <button type="button" onClick={() => setVisibleCount(Math.max(8, visibleCount - 8))} aria-label="Zoom in">−</button>
          <button type="button" onClick={() => setVisibleCount(Math.min(market.candles.length, visibleCount + 8))} aria-label="Zoom out">+</button>
          <button type="button" onClick={() => { setVisibleCount(market.candles.length); setPanOffset(0); }}>Reset</button>
          <button type="button" onClick={toggleFullscreen}>{isFullscreen ? "Exit full screen" : "Full screen"}</button>
        </div>
      </div>
      <p className="candle-details">
        {activeCandle
          ? `${activeCandle.datetime} · O ${formatPriceValue(market.symbol, activeCandle.open)} · H ${formatPriceValue(market.symbol, activeCandle.high)} · L ${formatPriceValue(market.symbol, activeCandle.low)} · C ${formatPriceValue(market.symbol, activeCandle.close)}`
          : `O ${formatPriceValue(market.symbol, candles.at(-1)?.open ?? market.price)} · H ${formatPriceValue(market.symbol, candles.at(-1)?.high ?? market.price)} · L ${formatPriceValue(market.symbol, candles.at(-1)?.low ?? market.price)} · C ${formatPriceValue(market.symbol, candles.at(-1)?.close ?? market.price)}`}
      </p>
      <svg
        className="market-chart interactive-market-chart"
        viewBox={`0 0 ${viewWidth} 160`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${market.name} live ${interval} candlestick chart; drag to pan, scroll to zoom`}
        onPointerMove={moveCrosshair}
        onPointerDown={(event) => { dragStart.current = { x: event.clientX, offset: panOffset }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerUp={() => { dragStart.current = null; }}
        onPointerLeave={() => { dragStart.current = null; setHoverIndex(null); }}
        onWheel={(event) => { event.preventDefault(); setVisibleCount(Math.max(8, Math.min(market.candles.length, visibleCount + (event.deltaY > 0 ? 8 : -8)))); }}
      >
        <rect x="720" y="0" width="60" height="160" fill="#161a25" />
        {Array.from({ length: 9 }, (_, index) => {
          const x = ((index + 1) / 10) * chartWidth;
          return <line key={`time-grid-${index}`} x1={x} x2={x} y1="0" y2="160" stroke="#252b36" strokeDasharray="4 6" />;
        })}
        <line x1="720" x2="720" y1="0" y2="160" stroke="#2b313d" />
        {priceTicks.map((price) => {
          const y = yFor(price);
          return (
            <g key={price}>
              <line x1="0" x2={chartWidth} y1={y} y2={y} stroke="#252b36" strokeDasharray="4 6" />
              <text className="price-scale-label" x="730" y={y + 3} textAnchor="start">{formatPriceValue(market.symbol, price)}</text>
            </g>
          );
        })}
        {candles.length > 0 && (
          <line
            x1="0"
            x2="720"
            y1={yFor(candles[candles.length - 1].close)}
            y2={yFor(candles[candles.length - 1].close)}
            stroke={candles[candles.length - 1].close >= candles[candles.length - 1].open ? "#26a69a" : "#ef5350"}
            strokeDasharray="3 3"
          />
        )}
        {candles.map((candle: Candle, index) => {
        const x = ((index + 0.5) / candles.length) * chartWidth;
        const openY = yFor(candle.open);
        const closeY = yFor(candle.close);
        const up = candle.close >= candle.open;
        const color = up ? "#26a69a" : "#ef5350";
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));
        return (
          <g key={candle.datetime} stroke={color} fill={color}>
            <line x1={x} x2={x} y1={yFor(candle.high)} y2={yFor(candle.low)} strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
            <rect x={x - candleWidth / 2} y={bodyTop} width={candleWidth} height={bodyHeight} rx=".5" />
            <title>{`${candle.datetime} · O ${formatPriceValue(market.symbol, candle.open)} · H ${formatPriceValue(market.symbol, candle.high)} · L ${formatPriceValue(market.symbol, candle.low)} · C ${formatPriceValue(market.symbol, candle.close)}`}</title>
          </g>
          );
        })}
        {showSma9 && <polyline points={sma9.map((value, index) => value === null ? null : `${((index + 0.5) / candles.length) * chartWidth},${yFor(value)}`).filter((point): point is string => point !== null).join(" ")} fill="none" stroke="#e6a84b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        {showSma21 && <polyline points={sma21.map((value, index) => value === null ? null : `${((index + 0.5) / candles.length) * chartWidth},${yFor(value)}`).filter((point): point is string => point !== null).join(" ")} fill="none" stroke="#7985c4" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        {hoverIndex !== null && hoverIndex >= start && hoverIndex < end && <line x1={((hoverIndex - start + 0.5) / candles.length) * chartWidth} x2={((hoverIndex - start + 0.5) / candles.length) * chartWidth} y1="0" y2="160" stroke="#75839a" strokeDasharray="3 3" />}
      </svg>
      {showRsi && <div className="rsi-chart"><span>RSI 14</span><svg viewBox={`0 0 ${chartWidth} 50`} preserveAspectRatio="none" role="img" aria-label="14-period relative strength index"><line x1="0" x2={chartWidth} y1="33" y2="33" stroke="#d7ddda" strokeDasharray="4 4" /><line x1="0" x2={chartWidth} y1="17" y2="17" stroke="#d7ddda" strokeDasharray="4 4" /><polyline points={visibleRsi} fill="none" stroke="#7985c4" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg></div>}
    </>
  );
}

function formatPrice(market: LiveMarket) {
  return formatPriceValue(market.symbol, market.price);
}

function formatTime(datetime: string) {
  const time = datetime.split(" ")[1];
  return time ? time.slice(0, 5) : datetime;
}

export function MarketPanel({ onOpenMarkets }: { onOpenMarkets?: () => void } = {}) {
  const [watchlist, setWatchlist] = useState(markets);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);
  const [liveMarketsByInterval, setLiveMarketsByInterval] = useState<Record<string, LiveMarket[]>>({});
  const [selectedSymbol, setSelectedSymbol] = useState(markets[0].symbol);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [interval, setInterval] = useState<(typeof chartIntervals)[number]["value"]>("5min");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MarketSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [alertsLoaded, setAlertsLoaded] = useState(false);
  const [alertDirection, setAlertDirection] = useState<PriceAlert["direction"]>("above");
  const [alertTarget, setAlertTarget] = useState("");
  const [showSma9, setShowSma9] = useState(false);
  const [showSma21, setShowSma21] = useState(false);
  const [showRsi, setShowRsi] = useState(false);
  const [historySize, setHistorySize] = useState(60);
  const [visibleCount, setVisibleCount] = useState(60);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [panOffset, setPanOffset] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const previousPrices = useRef<Record<string, number>>({});
  const watchlistKey = watchlist.map((market) => market.symbol).join(",");
  const marketDataKey = `${interval}:${historySize}:${watchlistKey}`;
  const liveMarkets = liveMarketsByInterval[marketDataKey] ?? [];
  const selected = liveMarkets.find((market) => market.symbol === selectedSymbol);
  const symbolList = watchlistKey;
  const retry = () => {
    setLoading(true);
    setRetryCount((count) => count + 1);
  };

  async function toggleFullscreen() {
    setFullscreenError("");
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (chartContainerRef.current?.requestFullscreen) {
        await chartContainerRef.current.requestFullscreen();
      } else {
        throw new Error("Full-screen mode is not supported by this browser.");
      }
    } catch (error) {
      setFullscreenError(error instanceof Error ? error.message : "Could not change chart display mode.");
    }
  }

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === chartContainerRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  useEffect(() => {
    const savedWatchlist = readStorage(watchlistStorageKey, markets, isMarketList);
    setWatchlist(savedWatchlist);
    setSelectedSymbol(savedWatchlist[0].symbol);
    setWatchlistLoaded(true);
    setAlerts(readStorage<PriceAlert[]>(alertsStorageKey, [], isAlertList));
    setAlertsLoaded(true);
  }, []);

  useEffect(() => {
    if (!watchlistLoaded) return;
    try {
      window.localStorage.setItem(watchlistStorageKey, JSON.stringify(watchlist));
    } catch (storageError) {
      console.error("Could not save market watchlist:", storageError);
    }
  }, [watchlist, watchlistLoaded]);

  useEffect(() => {
    if (!alertsLoaded) return;
    try {
      window.localStorage.setItem(alertsStorageKey, JSON.stringify(alerts));
    } catch (storageError) {
      console.error("Could not save market alerts:", storageError);
    }
  }, [alerts, alertsLoaded]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        const response = await fetch(`${API_URL}/api/markets/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const result = await response.json() as { results?: MarketSearchResult[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not search markets.");
        setSearchResults(result.results ?? []);
      } catch (searchFailure) {
        if (!(searchFailure instanceof DOMException && searchFailure.name === "AbortError")) {
          setSearchError(searchFailure instanceof Error ? searchFailure.message : "Could not search markets.");
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [searchQuery]);

  useEffect(() => {
    if (!watchlistLoaded) return;
    const controller = new AbortController();
    let active = true;

    async function loadMarkets() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ interval, symbols: symbolList, count: String(historySize) });
        const response = await fetch(`${API_URL}/api/markets?${params}`, { signal: controller.signal });
        const result = await response.json() as MarketResponse & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load live market data.");
        if (!Array.isArray(result.markets) || result.markets.length === 0) {
          throw new Error("The market data service returned no prices.");
        }
        if (active) {
          const currentPrices = Object.fromEntries(result.markets.map((market) => [market.symbol, market.price]));
          setAlerts((current) => {
            let changed = false;
            const updated = current.map((alert) => {
            if (alert.triggeredAt) return alert;
            const priceKey = `${interval}:${alert.symbol}`;
            const previousPrice = previousPrices.current[priceKey] ?? alert.baselinePrice;
            const latestPrice = currentPrices[alert.symbol];
            if (latestPrice === undefined) return alert;
            const crossed = alert.direction === "above"
              ? previousPrice < alert.target && latestPrice >= alert.target
              : previousPrice > alert.target && latestPrice <= alert.target;
            if (!crossed) return alert;
            changed = true;
            return { ...alert, triggeredAt: new Date().toISOString() };
            });
            return changed ? updated : current;
          });
          previousPrices.current = {
            ...previousPrices.current,
            ...Object.fromEntries(Object.entries(currentPrices).map(([symbol, price]) => [`${interval}:${symbol}`, price])),
          };
          setLiveMarketsByInterval((current) => ({ ...current, [marketDataKey]: result.markets }));
          setLoading(false);
          setError("");
        }
      } catch (loadError) {
        if (active && !(loadError instanceof DOMException && loadError.name === "AbortError")) {
          setError(loadError instanceof Error ? loadError.message : "Could not load live market data.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadMarkets();
    const intervalId = window.setInterval(() => void loadMarkets(), 5 * 60 * 1000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [historySize, interval, marketDataKey, retryCount, symbolList, watchlistLoaded]);

  const visibleCandles = selected?.candles.slice(
    Math.max(0, selected.candles.length - panOffset - visibleCount),
    Math.max(0, selected.candles.length - panOffset),
  ) ?? [];
  const axisLabels = [0, 0.25, 0.5, 0.75, 1].map((fraction) => formatTime(
    visibleCandles[Math.round((visibleCandles.length - 1) * fraction)]?.datetime ?? "",
  ));

  function addToWatchlist(result: MarketSearchResult) {
    setWatchlist((current) => {
      if (current.some((item) => item.symbol === result.symbol) || current.length >= maximumWatchlistSize) return current;
      return [...current, { symbol: result.symbol, name: result.name }];
    });
    setSelectedSymbol(result.symbol);
    setSearchQuery("");
    setSearchResults([]);
  }

  function removeFromWatchlist(symbol: string) {
    if (watchlist.length <= 1) return;
    const updated = watchlist.filter((market) => market.symbol !== symbol);
    if (selectedSymbol === symbol) setSelectedSymbol(updated[0].symbol);
    setWatchlist(updated);
    setAlerts((current) => current.filter((alert) => alert.symbol !== symbol));
  }

  function addPriceAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Number(alertTarget);
    if (!selected || !Number.isFinite(target) || target <= 0) return;
    setAlerts((current) => [...current, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      symbol: selected.symbol,
      direction: alertDirection,
      target,
      baselinePrice: selected.price,
    }]);
    setAlertTarget("");
  }

  return (
    <section className="panel market-panel">
      <div className="panel-heading">
        <div><div className="panel-title">Market watch</div><div className="panel-subtitle">Twelve Data · {chartIntervals.find((option) => option.value === interval)?.label} · {historySize}-candle history · refreshes every 5 minutes</div></div>
        {onOpenMarkets && <button className="text-link" onClick={onOpenMarkets}>View markets <Icon name="chevron" size={14} /></button>}
      </div>
      <div className="market-controls">
        <div className="period-selector" role="group" aria-label="Candlestick timeframe">
          {chartIntervals.map((option) => (
            <button type="button" className={interval === option.value ? "selected" : ""} aria-pressed={interval === option.value} key={option.value} onClick={() => { setInterval(option.value); setPanOffset(0); }}>
              {option.label}
            </button>
          ))}
        </div>
        <label className="history-size-selector">
          <span>History</span>
          <select
            aria-label="Candlestick history"
            value={historySize}
            onChange={(event) => {
              const nextSize = Number(event.target.value);
              setHistorySize(nextSize);
              setVisibleCount(nextSize);
              setPanOffset(0);
            }}
          >
            {[60, 120, 250, 500].map((count) => <option key={count} value={count}>{count} candles</option>)}
          </select>
        </label>
        <form className="market-search" onSubmit={(event) => { event.preventDefault(); if (searchResults[0]) addToWatchlist(searchResults[0]); }}>
          <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search a market (e.g. BTC/USD)" aria-label="Search markets" maxLength={30} />
          {searchLoading && <span role="status">Searching…</span>}
        </form>
      </div>
      {searchQuery.trim().length >= 2 && (searchError || searchResults.length > 0 || (!searchLoading && !searchError)) && (
        <div className="market-search-results" role={searchError ? "alert" : "listbox"} aria-label="Market search results">
          {searchError && <p>{searchError}</p>}
          {searchResults.map((result) => {
            const alreadyAdded = watchlist.some((item) => item.symbol === result.symbol);
            return (
              <button type="button" role="option" aria-selected={alreadyAdded} key={`${result.symbol}-${result.exchange}`} onClick={() => addToWatchlist(result)} disabled={alreadyAdded || watchlist.length >= maximumWatchlistSize}>
                <strong>{result.symbol}</strong><span>{result.name}</span><small>{result.instrumentType}{result.exchange ? ` · ${result.exchange}` : ""}</small>
                <span>{alreadyAdded ? "Added" : watchlist.length >= maximumWatchlistSize ? "Watchlist full" : "Add"}</span>
              </button>
            );
          })}
          {searchResults.length === 0 && !searchLoading && !searchError && <p>No matching markets.</p>}
        </div>
      )}
      {selected ? (
        <>
          <div className="market-chart-container trading-chart-shell" ref={chartContainerRef}>
            <CandleChart
              market={selected}
              interval={interval}
              showSma9={showSma9}
              showSma21={showSma21}
              showRsi={showRsi}
              visibleCount={Math.min(visibleCount, selected.candles.length)}
              setVisibleCount={(count) => { setVisibleCount(count); setPanOffset(0); }}
              hoverIndex={hoverIndex}
              setHoverIndex={setHoverIndex}
              panOffset={panOffset}
              setPanOffset={setPanOffset}
              setShowSma9={setShowSma9}
              setShowSma21={setShowSma21}
              setShowRsi={setShowRsi}
              toggleFullscreen={() => void toggleFullscreen()}
              isFullscreen={isFullscreen}
            />
            <div className="chart-axis">{axisLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div>
          </div>
          {fullscreenError && <p className="fullscreen-error" role="alert">{fullscreenError}</p>}
        </>
      ) : (
        <div className="market-data-status" role={error ? "alert" : "status"}>
          {error || (loading ? "Loading live market prices…" : "Waiting for live market prices…")}
          {error && <button type="button" onClick={retry} disabled={loading}>Retry</button>}
        </div>
      )}
      {error && selected && (
        <div className="market-data-status market-data-error" role="alert">
          <span>Refresh failed: {error}</span>
          <button type="button" onClick={retry} disabled={loading}>Retry</button>
        </div>
      )}
      <div className="watchlist">
        {watchlist.map((market) => {
          const liveMarket = liveMarkets.find((item) => item.symbol === market.symbol);
          const isUp = liveMarket ? liveMarket.changePct >= 0 : false;
          return (
            <div className="watch-row-container" key={market.symbol}>
              <button className={`watch-row${market.symbol === selectedSymbol ? " chosen" : ""}`} onClick={() => { setSelectedSymbol(market.symbol); setPanOffset(0); }} aria-pressed={market.symbol === selectedSymbol}>
                <span className={`pair-icon ${market.symbol === "XAU/USD" ? "gold" : ""}`}>{market.symbol === "XAU/USD" ? "Au" : market.symbol.slice(0, 2)}</span>
                <span className="pair-copy"><strong>{market.symbol}</strong><small>{market.name}</small></span>
                <span className="pair-spark">{liveMarket && <Sparkline market={liveMarket} />}</span>
                <span className="pair-price">
                  <strong>{liveMarket ? formatPrice(liveMarket) : "—"}</strong>
                  {liveMarket && <small className={isUp ? "positive" : "negative"}>{isUp ? "+" : ""}{liveMarket.changePct.toFixed(2)}%</small>}
                </span>
              </button>
              <button type="button" className="watch-remove" aria-label={`Remove ${market.symbol} from watchlist`} title={`Remove ${market.symbol}`} disabled={watchlist.length <= 1} onClick={() => removeFromWatchlist(market.symbol)}>×</button>
            </div>
          );
        })}
      </div>
      <section className="market-alerts" aria-label="Price alerts">
        <h3>Price alerts</h3>
        {selected && (
          <form className="market-alert-form" onSubmit={addPriceAlert}>
            <label>
              <span>Notify when {selected.symbol} is</span>
              <select value={alertDirection} onChange={(event) => setAlertDirection(event.target.value as PriceAlert["direction"])}>
                <option value="above">above</option>
                <option value="below">below</option>
              </select>
            </label>
            <input type="number" step="any" min="0" required value={alertTarget} onChange={(event) => setAlertTarget(event.target.value)} placeholder={formatPrice(selected)} aria-label="Alert target price" />
            <button type="submit">Add alert</button>
          </form>
        )}
        {alerts.length === 0
          ? <p className="market-alert-empty">No alerts set. Alerts check while this dashboard is open.</p>
          : <ul>{alerts.map((alert) => (
              <li key={alert.id} className={alert.triggeredAt ? "alert-triggered" : ""}>
                <span role={alert.triggeredAt ? "status" : undefined}>
                  {alert.triggeredAt ? `Triggered: ${alert.symbol} crossed ${formatPriceValue(alert.symbol, alert.target)} ${alert.direction}` : `${alert.symbol} ${alert.direction} ${formatPriceValue(alert.symbol, alert.target)}`}
                </span>
                <button type="button" onClick={() => setAlerts((current) => current.filter((item) => item.id !== alert.id))} aria-label={`Remove ${alert.symbol} price alert`}>Remove</button>
              </li>
            ))}</ul>}
      </section>
      <p className="data-disclaimer">
        {selected ? `Last candle: ${selected.updatedAt}. ` : ""}
        Search and alerts are saved in this browser. Alerts check every 5 minutes while this dashboard is open. Market data timing depends on your Twelve Data plan. For education only, not trading advice.
      </p>
    </section>
  );
}
