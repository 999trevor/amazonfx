import assert from "node:assert/strict";
import { test } from "node:test";

process.env.JWT_SECRET ??= "test-only-secret-never-use-in-production";

const { normalizeKenyanPhone, toMinorUnits } = await import("../src/routes/payments.js");
const { parsePaystackSupportedCurrencies } = await import("../src/config.js");

test("normalizes Kenyan mobile numbers for M-Pesa", () => {
  assert.equal(normalizeKenyanPhone("0712 345 678"), "254712345678");
  assert.equal(normalizeKenyanPhone("+254 712 345 678"), "254712345678");
  assert.equal(normalizeKenyanPhone("254112345678"), "254112345678");
  assert.equal(normalizeKenyanPhone("12345"), null);
});

test("converts KES and USD prices to provider minor units", () => {
  assert.equal(toMinorUnits(100), 10000);
  assert.equal(toMinorUnits(12.34), 1234);
  assert.equal(toMinorUnits("0.29"), 29);
});

test("parses explicitly enabled Paystack currencies", () => {
  assert.deepEqual(parsePaystackSupportedCurrencies(" kes, USD,kes "), ["KES", "USD"]);
  assert.deepEqual(parsePaystackSupportedCurrencies(""), []);
  assert.throws(() => parsePaystackSupportedCurrencies("KES,EUR"), /only contain KES and USD/);
});
