import { Router } from "express";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import {
  createMarketDataService,
  MarketDataConfigurationError,
  marketHistorySizes,
  marketIntervals,
} from "../market-data.js";

const router = Router();
const marketData = createMarketDataService({ apiKey: config.twelveDataApiKey });
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many market searches. Please try again later." },
});
const marketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  skip: (req) => {
    const interval = req.query.interval ?? "5min";
    const count = req.query.count === undefined ? 60 : Number(req.query.count);
    const symbols = req.query.symbols === undefined
      ? ["EUR/USD", "GBP/USD", "XAU/USD", "USD/JPY"]
      : typeof req.query.symbols === "string" ? req.query.symbols.split(",") : null;
    return symbols !== null && marketData.hasCachedMarkets(interval, symbols, count);
  },
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many uncached market data requests. Please wait a few minutes before requesting new symbols or timeframes." },
});
const calendarLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many economic calendar requests. Please try again later." },
});

router.get("/", marketLimiter, async (req, res) => {
  const requestedInterval = req.query.interval ?? "5min";
  if (typeof requestedInterval !== "string" || !marketIntervals.includes(requestedInterval)) {
    res.status(400).json({ error: `interval must be one of: ${marketIntervals.join(", ")}.` });
    return;
  }
  const requestedHistorySize = req.query.count === undefined ? 60 : Number(req.query.count);
  if (!Number.isInteger(requestedHistorySize) || !marketHistorySizes.includes(requestedHistorySize)) {
    res.status(400).json({ error: `count must be one of: ${marketHistorySizes.join(", ")}.` });
    return;
  }
  const symbols = req.query.symbols === undefined
    ? undefined
    : typeof req.query.symbols === "string" ? req.query.symbols.split(",") : null;
  if (symbols === null) {
    res.status(400).json({ error: "symbols must be a comma-separated list." });
    return;
  }

  try {
    res.json(await marketData.getMarkets(requestedInterval, symbols, requestedHistorySize));
  } catch (error) {
    if (error instanceof RangeError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof MarketDataConfigurationError) {
      res.status(503).json({
        error: "Live market data is not configured. Add your Twelve Data API key to backend/.env and restart the API.",
      });
      return;
    }

    console.error("Could not retrieve live market data.");
    res.status(502).json({
      error: "Live market data is temporarily unavailable. Check your Twelve Data API key and usage limits.",
    });
  }
});

router.get("/calendar", calendarLimiter, async (_req, res) => {
  try {
    res.json({ source: "Fair Economy calendar", events: await marketData.getEconomicCalendar() });
  } catch {
    console.error("Could not retrieve the economic calendar.");
    res.status(502).json({ error: "Economic calendar is temporarily unavailable." });
  }
});

router.get("/search", searchLimiter, async (req, res) => {
  const query = req.query.q;
  if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 30) {
    res.status(400).json({ error: "Search query must be between 2 and 30 characters." });
    return;
  }

  try {
    res.json({ results: await marketData.searchSymbols(query) });
  } catch (error) {
    if (error instanceof MarketDataConfigurationError) {
      res.status(503).json({ error: "Live market search is not configured. Add your Twelve Data API key and restart the API." });
      return;
    }

    console.error("Could not search live market symbols.");
    res.status(502).json({ error: "Market search is temporarily unavailable. Check your Twelve Data API key and usage limits." });
  }
});

export default router;
