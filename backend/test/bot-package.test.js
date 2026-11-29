import assert from "node:assert/strict";
import test from "node:test";
import {
  BOT_PACKAGE_KEY_PATTERN,
  BOT_PACKAGE_MAX_BYTES,
  getBotPackageExtension,
} from "../src/bot-package.js";

test("accepts supported package formats and recognizes Android APK files", () => {
  const apk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]);
  assert.equal(getBotPackageExtension("android-bot.apk", apk), ".apk");
  assert.equal(getBotPackageExtension("mt5-bot.ex5", Buffer.from([0x01])), ".ex5");
  assert.equal(getBotPackageExtension("setup.zip", Buffer.from([0x01])), ".zip");
  assert.equal(BOT_PACKAGE_KEY_PATTERN.test(`${"a".repeat(48)}.apk`), true);
});

test("rejects malformed, empty, unsupported, oversized, and non-ZIP APK uploads", () => {
  assert.equal(getBotPackageExtension("../bot.apk", Buffer.from([0x50, 0x4b, 0x03, 0x04])), null);
  assert.equal(getBotPackageExtension("bot.exe", Buffer.from([0x01])), null);
  assert.equal(getBotPackageExtension("bot.apk", Buffer.alloc(0)), null);
  assert.equal(getBotPackageExtension("bot.apk", Buffer.from([0x00, 0x00, 0x00, 0x00])), null);
  assert.equal(getBotPackageExtension("bot.apk", Buffer.alloc(BOT_PACKAGE_MAX_BYTES + 1)), null);
});
