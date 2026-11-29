import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const backendDirectory = fileURLToPath(new URL("..", import.meta.url));

function loadPoolConfig(poolEnvironment = {}) {
  const env = {
    ...process.env,
    DOTENV_CONFIG_PATH: "/dev/null",
    JWT_SECRET: "test-only-config-secret-with-32-characters",
  };
  delete env.DB_POOL_CONNECTION_LIMIT;
  delete env.DB_POOL_QUEUE_LIMIT;
  Object.assign(env, poolEnvironment);

  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", 'import { config } from "./src/config.js"; console.log(JSON.stringify(config.database));'],
    { cwd: backendDirectory, env, encoding: "utf8" },
  );

  return result;
}

test("database pool configuration uses conservative defaults", () => {
  const result = loadPoolConfig();

  assert.equal(result.status, 0, result.stderr);
  const database = JSON.parse(result.stdout.trim());
  assert.equal(database.connectionLimit, 10);
  assert.equal(database.queueLimit, 50);
});

test("database pool limits accept the minimum and maximum values", () => {
  const minimum = loadPoolConfig({
    DB_POOL_CONNECTION_LIMIT: "1",
    DB_POOL_QUEUE_LIMIT: "1",
  });
  assert.equal(minimum.status, 0, minimum.stderr);
  assert.equal(JSON.parse(minimum.stdout.trim()).connectionLimit, 1);
  assert.equal(JSON.parse(minimum.stdout.trim()).queueLimit, 1);

  const maximum = loadPoolConfig({
    DB_POOL_CONNECTION_LIMIT: "32",
    DB_POOL_QUEUE_LIMIT: "250",
  });
  assert.equal(maximum.status, 0, maximum.stderr);
  assert.equal(JSON.parse(maximum.stdout.trim()).connectionLimit, 32);
  assert.equal(JSON.parse(maximum.stdout.trim()).queueLimit, 250);
});

test("database pool limits reject invalid, unsafe, and excessive values at startup", () => {
  for (const [name, value, maximum] of [
    ["DB_POOL_CONNECTION_LIMIT", "0", 32],
    ["DB_POOL_CONNECTION_LIMIT", "-1", 32],
    ["DB_POOL_CONNECTION_LIMIT", "not-a-number", 32],
    ["DB_POOL_CONNECTION_LIMIT", "", 32],
    ["DB_POOL_CONNECTION_LIMIT", "1.5", 32],
    ["DB_POOL_CONNECTION_LIMIT", "1e2", 32],
    ["DB_POOL_CONNECTION_LIMIT", "9007199254740992", 32],
    ["DB_POOL_CONNECTION_LIMIT", "33", 32],
    ["DB_POOL_QUEUE_LIMIT", "0", 250],
    ["DB_POOL_QUEUE_LIMIT", "-1", 250],
    ["DB_POOL_QUEUE_LIMIT", "not-a-number", 250],
    ["DB_POOL_QUEUE_LIMIT", "", 250],
    ["DB_POOL_QUEUE_LIMIT", "2.5", 250],
    ["DB_POOL_QUEUE_LIMIT", "1e3", 250],
    ["DB_POOL_QUEUE_LIMIT", "9007199254740992", 250],
    ["DB_POOL_QUEUE_LIMIT", "251", 250],
  ]) {
    const result = loadPoolConfig({ [name]: value });

    assert.notEqual(result.status, 0, `${name}=${value} should fail startup`);
    assert.match(result.stderr, new RegExp(`${name} must be a whole number between 1 and ${maximum}`));
  }
});
