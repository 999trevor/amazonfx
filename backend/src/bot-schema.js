import { z } from "zod";
import { isBotDemoVideoUrl } from "./bot-demo-video-links.js";

export const botSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(1).max(2000),
  monthly_price: z.number().finite().min(0).max(99999999.99),
  platform_compatibility: z.string().trim().min(1).max(255),
  setup_information: z.string().trim().min(1).max(2000),
  specifications: z.string().trim().min(1).max(5000),
  test_type: z.enum(["not_provided", "backtest", "demo_forward_test", "live_verified"]),
  test_period: z.string().trim().min(1).max(120),
  test_methodology: z.string().trim().max(5000),
  test_data_source: z.string().trim().min(1).max(255),
  cost_assumptions: z.string().trim().min(1).max(500),
  risk_disclosure: z.string().trim().max(3000),
  demo_video_url: z.union([
    z.literal(""),
    z.string().trim().url().max(1000).refine(isBotDemoVideoUrl, "Demo videos must use a valid YouTube or Vimeo HTTPS video link."),
  ]).optional().default("").transform((value) => value || null),
  performance_report_url: z.union([
    z.literal(""),
    z.string().trim().url().max(1000).refine((value) => value.startsWith("https://"), "Report links must use HTTPS."),
  ]).transform((value) => value || null),
  listing_status: z.enum(["published", "hidden"]),
});
