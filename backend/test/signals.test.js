import assert from "node:assert/strict";
import { test } from "node:test";
import { signalCreateSchema, signalStatusSchema } from "../src/signal-schema.js";

test("accepts valid BUY and SELL signals", () => {
  const buy = signalCreateSchema.safeParse({
    symbol: "eur/usd",
    direction: "BUY",
    entry_price: 1.08,
    stop_loss: 1.07,
    take_profit: 1.1,
    timeframe: "15m",
  });
  const sell = signalCreateSchema.safeParse({
    symbol: "GBP/USD",
    direction: "SELL",
    entry_price: 1.25,
    stop_loss: 1.26,
    take_profit: 1.23,
    timeframe: "1h",
  });

  assert.equal(buy.success, true);
  if (buy.success) assert.equal(buy.data.symbol, "EUR/USD");
  assert.equal(sell.success, true);
});

test("normalizes six-letter forex pairs without a slash", () => {
  const result = signalCreateSchema.safeParse({
    symbol: "eurusd",
    direction: "BUY",
    entry_price: 1.08,
    stop_loss: 1.07,
    take_profit: 1.1,
    timeframe: "15m",
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.symbol, "EUR/USD");
});

test("rejects signal prices that contradict the direction", () => {
  const result = signalCreateSchema.safeParse({
    symbol: "EUR/USD",
    direction: "BUY",
    entry_price: 1.08,
    stop_loss: 1.09,
    take_profit: 1.07,
    timeframe: "15m",
  });

  assert.equal(result.success, false);
});

test("rejects malformed symbols and unsupported timeframes", () => {
  const result = signalCreateSchema.safeParse({
    symbol: "EUR/USD;DROP",
    direction: "BUY",
    entry_price: 1.08,
    stop_loss: 1.07,
    take_profit: 1.1,
    timeframe: "2m",
  });

  assert.equal(result.success, false);
  if (!result.success) {
    assert.match(result.error.issues[0]?.message ?? "", /Enter the pair as EUR\/USD/);
  }
});

test("accepts only supported signal statuses", () => {
  assert.equal(signalStatusSchema.safeParse({ status: "tp_hit" }).success, true);
  assert.equal(signalStatusSchema.safeParse({ status: "pending" }).success, false);
});
