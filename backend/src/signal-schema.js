import { z } from "zod";

export const signalStatusValues = ["active", "tp_hit", "sl_hit", "closed", "cancelled"];
const signalPriceSchema = z.number().positive().max(999999999999.99999999);
const signalSymbolSchema = z.string()
  .trim()
  .toUpperCase()
  .transform((symbol) => /^[A-Z]{6}$/.test(symbol)
    ? `${symbol.slice(0, 3)}/${symbol.slice(3)}`
    : symbol)
  .pipe(z.string().regex(
    /^[A-Z0-9._-]{1,15}\/[A-Z0-9._-]{1,15}$/,
    "Enter the pair as EUR/USD. Six-letter forex pairs such as EURUSD are also accepted.",
  ));

export const signalCreateSchema = z.object({
  symbol: signalSymbolSchema,
  direction: z.enum(["BUY", "SELL"]),
  entry_price: signalPriceSchema,
  stop_loss: signalPriceSchema,
  take_profit: signalPriceSchema,
  timeframe: z.enum(["1m", "5m", "15m", "1h", "4h", "1d"]),
  analysis: z.string().trim().max(2000).optional().default(""),
}).strict().superRefine((signal, context) => {
  const validLevels = signal.direction === "BUY"
    ? signal.stop_loss < signal.entry_price && signal.entry_price < signal.take_profit
    : signal.take_profit < signal.entry_price && signal.entry_price < signal.stop_loss;
  if (!validLevels) {
    context.addIssue({
      code: "custom",
      path: ["stop_loss", "take_profit"],
      message: "For a BUY, stop loss must be below entry and take profit above it; reverse those levels for a SELL.",
    });
  }
});

export const signalStatusSchema = z.object({
  status: z.enum(signalStatusValues),
}).strict();
