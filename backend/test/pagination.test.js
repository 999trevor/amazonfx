import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLimitOffset, parsePageLimit } from "../src/utils/pagination.js";

test("bounded pagination accepts defaults and valid values", () => {
  assert.deepEqual(parseLimitOffset({}), { limit: 20, offset: 0 });
  assert.deepEqual(parseLimitOffset({ limit: "50", offset: "100" }), { limit: 50, offset: 100 });
  assert.deepEqual(parsePageLimit({}), { page: 1, limit: 50, offset: 0 });
  assert.deepEqual(parsePageLimit({ page: "3", limit: "25" }), { page: 3, limit: 25, offset: 50 });
});

test("bounded pagination rejects invalid and excessive values", () => {
  for (const query of [
    { limit: "0" },
    { limit: "51" },
    { limit: "1.5" },
    { offset: "-1" },
    { offset: "100001" },
  ]) {
    assert.ok("error" in parseLimitOffset(query), JSON.stringify(query));
  }

  for (const query of [
    { page: "0" },
    { page: "10002" },
    { page: "1.5" },
    { limit: "101" },
  ]) {
    assert.ok("error" in parsePageLimit(query), JSON.stringify(query));
  }
});
