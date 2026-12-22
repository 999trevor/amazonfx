import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DATABASE_POOL_CONNECTION_LIMIT_DEFAULT = 10;
const DATABASE_POOL_CONNECTION_LIMIT_MAX = 32;
const DATABASE_POOL_QUEUE_LIMIT_DEFAULT = 50;
const DATABASE_POOL_QUEUE_LIMIT_MAX = 250;
const PAYSTACK_SUPPORTED_CURRENCIES = new Set(["KES", "USD"]);

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function positiveIntegerEnv(name, defaultValue, maximum) {
  const rawValue = process.env[name];
  if (rawValue === undefined) return defaultValue;

  const value = Number(rawValue);
  if (!/^\d+$/.test(rawValue) || !Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be a whole number between 1 and ${maximum}.`);
  }
  return value;
}

export function parsePaystackSupportedCurrencies(value) {
  const currencies = value.split(",").map((currency) => currency.trim().toUpperCase()).filter(Boolean);
  const unsupported = currencies.filter((currency) => !PAYSTACK_SUPPORTED_CURRENCIES.has(currency));
  if (unsupported.length > 0) {
    throw new Error(`PAYSTACK_SUPPORTED_CURRENCIES may only contain KES and USD; unsupported: ${unsupported.join(", ")}.`);
  }
  return [...new Set(currencies)];
}

const jwtSecret = required("JWT_SECRET");
const mpesaTransactionType = process.env.MPESA_TRANSACTION_TYPE ?? "CustomerPayBillOnline";
if (jwtSecret.length < 32 || jwtSecret.startsWith("replace-this-")) {
  throw new Error("JWT_SECRET must be a unique value of at least 32 characters.");
}

const port = Number(process.env.PORT ?? 4000);
const databasePort = Number(process.env.DB_PORT ?? 3306);
const databasePoolConnectionLimit = positiveIntegerEnv(
  "DB_POOL_CONNECTION_LIMIT",
  DATABASE_POOL_CONNECTION_LIMIT_DEFAULT,
  DATABASE_POOL_CONNECTION_LIMIT_MAX,
);
const databasePoolQueueLimit = positiveIntegerEnv(
  "DB_POOL_QUEUE_LIMIT",
  DATABASE_POOL_QUEUE_LIMIT_DEFAULT,
  DATABASE_POOL_QUEUE_LIMIT_MAX,
);
const botPackageStorageDir = process.env.BOT_PACKAGE_STORAGE_DIR
  ? path.resolve(process.env.BOT_PACKAGE_STORAGE_DIR)
  : fileURLToPath(new URL("../storage/bots/", import.meta.url));
const botDemoVideoStorageDir = process.env.BOT_DEMO_VIDEO_STORAGE_DIR
  ? path.resolve(process.env.BOT_DEMO_VIDEO_STORAGE_DIR)
  : path.join(botPackageStorageDir, "demo-videos");
const classResourceStorageDir = process.env.CLASS_RESOURCE_STORAGE_DIR
  ? path.resolve(process.env.CLASS_RESOURCE_STORAGE_DIR)
  : fileURLToPath(new URL("../storage/class-resources/", import.meta.url));
const mpesaEnvironment = process.env.MPESA_ENV ?? "sandbox";
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}
if (!Number.isInteger(databasePort) || databasePort < 1 || databasePort > 65535) {
  throw new Error("DB_PORT must be a valid TCP port.");
}
if (!["sandbox", "production"].includes(mpesaEnvironment)) {
  throw new Error("MPESA_ENV must be sandbox or production.");
}
if (!["CustomerPayBillOnline", "CustomerBuyGoodsOnline"].includes(mpesaTransactionType)) {
  throw new Error("MPESA_TRANSACTION_TYPE must be CustomerPayBillOnline or CustomerBuyGoodsOnline.");
}

export const config = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER ?? "",
    password: process.env.SMTP_PASSWORD ?? "",
    from: process.env.SMTP_FROM ?? "",
  },
  twelveDataApiKey: process.env.TWELVE_DATA_API_KEY ?? "",
  paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY ?? "",
  jwtSecret,
  redisUrl: process.env.REDIS_URL ?? "",
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ?? "",
  paystackSupportedCurrencies: parsePaystackSupportedCurrencies(
    process.env.PAYSTACK_SUPPORTED_CURRENCIES ?? "",
  ),
  mpesa: {
    environment: mpesaEnvironment,
    consumerKey: process.env.MPESA_CONSUMER_KEY ?? "",
    consumerSecret: process.env.MPESA_CONSUMER_SECRET ?? "",
    shortcode: process.env.MPESA_SHORTCODE ?? "",
    passkey: process.env.MPESA_PASSKEY ?? "",
    callbackUrl: process.env.MPESA_CALLBACK_URL ?? "",
    transactionType: mpesaTransactionType,
  },
  database: {
    host: required("DB_HOST", "127.0.0.1"),
    port: databasePort,
    name: required("DB_NAME", "amazonfx"),
    user: required("DB_USER", "root"),
    password: process.env.DB_PASSWORD ?? "",
    connectionLimit: databasePoolConnectionLimit,
    queueLimit: databasePoolQueueLimit,
  },
  botPackageStorageDir,
  botDemoVideoStorageDir,
  classResourceStorageDir,
});
