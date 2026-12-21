import assert from "node:assert/strict";
import { test } from "node:test";
import { botSchema } from "../src/bot-schema.js";
import {
  BOT_DEMO_VIDEO_MAX_BYTES,
  BOT_DEMO_VIDEO_KEY_PATTERN,
  getBotDemoVideoExtension,
} from "../src/bot-video.js";
import {
  getBotDemoVideoEmbedUrl,
  isBotDemoVideoUrl,
} from "../src/bot-demo-video-links.js";

const validBot = {
  name: "EMA SCALPER",
  description: "An automated trading product.",
  monthly_price: 100,
  platform_compatibility: "To be confirmed",
  setup_information: "Setup details are being prepared.",
  specifications: "Specifications pending administrator review.",
  test_type: "not_provided",
  test_period: "Not provided",
  test_methodology: "",
  test_data_source: "Not provided",
  cost_assumptions: "Not provided",
  risk_disclosure: "",
  demo_video_url: "",
  performance_report_url: "",
  listing_status: "published",
};

test("accepts a valid editable bot listing", () => {
  assert.equal(botSchema.safeParse(validBot).success, true);
  assert.equal(botSchema.safeParse({ ...validBot, monthly_price: 0 }).success, true);
});

test("rejects invalid bot pricing, listing status, and empty product details", () => {
  assert.equal(botSchema.safeParse({ ...validBot, monthly_price: -1 }).success, false);
  assert.equal(botSchema.safeParse({ ...validBot, listing_status: "active" }).success, false);
  assert.equal(botSchema.safeParse({ ...validBot, description: " " }).success, false);
});

test("accepts performance methodology fields and only HTTPS report links", () => {
  assert.equal(botSchema.safeParse({
    ...validBot,
    test_type: "backtest",
    test_period: "Jan-June 2025",
    test_methodology: "Historical demo simulation.",
    test_data_source: "Broker demo data",
    cost_assumptions: "Spread and commission included.",
    risk_disclosure: "Can lose money.",
    performance_report_url: "https://example.com/report",
  }).success, true);

  assert.equal(botSchema.safeParse({
    ...validBot,
    performance_report_url: "javascript:alert(1)",
  }).success, false);
  assert.equal(botSchema.safeParse({
    ...validBot,
    test_type: "guaranteed_profit",
  }).success, false);
});

test("accepts only HTTPS YouTube and Vimeo demo video links", () => {
  for (const demo_video_url of [
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://vimeo.com/123456789",
  ]) {
    assert.equal(botSchema.safeParse({ ...validBot, demo_video_url }).success, true);
  }

  for (const demo_video_url of [
    "http://youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://example.com/video",
    "javascript:alert(1)",
  ]) {
    assert.equal(botSchema.safeParse({ ...validBot, demo_video_url }).success, false);
  }
});

test("converts supported video URLs to safe in-page embeds", () => {
  assert.equal(getBotDemoVideoEmbedUrl("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(getBotDemoVideoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(getBotDemoVideoEmbedUrl("https://youtube.com/shorts/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(getBotDemoVideoEmbedUrl("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789");
  for (const url of [
    "https://example.com/video",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=short",
    "http://youtu.be/dQw4w9WgXcQ",
    "https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ",
  ]) {
    assert.equal(getBotDemoVideoEmbedUrl(url), null);
    assert.equal(isBotDemoVideoUrl(url), false);
  }
});

test("validates uploaded MP4 and WebM demo-video file signatures and names", () => {
  const mp4 = Buffer.alloc(12);
  mp4.write("ftyp", 4, "ascii");
  assert.equal(getBotDemoVideoExtension("setup.mp4", mp4), ".mp4");

  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01]);
  assert.equal(getBotDemoVideoExtension("setup.webm", webm), ".webm");

  assert.equal(getBotDemoVideoExtension("../setup.mp4", mp4), null);
  assert.equal(getBotDemoVideoExtension("setup.mp4", Buffer.from("not a video")), null);
  assert.equal(getBotDemoVideoExtension("setup.exe", mp4), null);
  assert.equal(getBotDemoVideoExtension("setup.webm", mp4), null);
  assert.equal(getBotDemoVideoExtension("empty.webm", Buffer.alloc(0)), null);
  assert.equal(
    getBotDemoVideoExtension("too-large.mp4", Buffer.alloc(BOT_DEMO_VIDEO_MAX_BYTES + 1)),
    null,
  );
  assert.equal(
    BOT_DEMO_VIDEO_KEY_PATTERN.test(`${"a".repeat(48)}.mp4`),
    true,
  );
  assert.equal(BOT_DEMO_VIDEO_KEY_PATTERN.test("../video.mp4"), false);
});
