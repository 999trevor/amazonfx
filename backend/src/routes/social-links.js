import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireUser } from "../auth.js";
import { pool } from "../db.js";
import { logAdminAction } from "../utils/audit.js";

const router = Router();
const platforms = ["telegram", "tiktok", "whatsapp"];

function isAllowedProfileUrl(platform, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;

  if (platform === "telegram") {
    return url.hostname === "t.me" && /^\/\+?[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  }
  if (platform === "tiktok") {
    return ["tiktok.com", "www.tiktok.com"].includes(url.hostname)
      && /^\/@[A-Za-z0-9._]+\/?$/.test(url.pathname);
  }
  return platform === "whatsapp"
    && url.hostname === "wa.me"
    && /^\/\d{8,15}\/?$/.test(url.pathname);
}

const socialLinkSchema = z.object({
  platform: z.enum(["telegram", "tiktok", "whatsapp"]),
  url: z.string().trim().min(1).max(1000),
  enabled: z.boolean(),
}).strict();

const updateSchema = z.object({
  links: z.array(socialLinkSchema).length(3),
}).strict().superRefine(({ links }, context) => {
  const seen = new Set();
  for (const [index, link] of links.entries()) {
    if (seen.has(link.platform)) {
      context.addIssue({
        code: "custom",
        message: "Each social platform must appear exactly once.",
        path: ["links", index, "platform"],
      });
    }
    seen.add(link.platform);
    if (!isAllowedProfileUrl(link.platform, link.url)) {
      context.addIssue({
        code: "custom",
        message: `Enter a valid HTTPS ${link.platform} profile link.`,
        path: ["links", index, "url"],
      });
    }
  }
});

function sortLinks(links) {
  return links.sort((left, right) => platforms.indexOf(left.platform) - platforms.indexOf(right.platform));
}

async function loadLinks(includeDisabled = false) {
  const [rows] = await pool.execute(
    `SELECT platform, profile_url AS url, is_enabled AS enabled
     FROM social_links${includeDisabled ? "" : " WHERE is_enabled = TRUE"}`,
  );
  return sortLinks(rows.map((link) => ({
    platform: link.platform,
    url: link.url,
    enabled: Boolean(link.enabled),
  })));
}

router.get("/", async (_req, res, next) => {
  try {
    res.json({ links: await loadLinks() });
  } catch (error) {
    next(error);
  }
});

router.get("/manage", requireUser, requireAdmin, async (_req, res, next) => {
  try {
    res.json({ links: await loadLinks(true) });
  } catch (error) {
    next(error);
  }
});

router.put("/manage", requireUser, requireAdmin, async (req, res, next) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Social links are invalid." });
    return;
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    for (const link of sortLinks(parsed.data.links)) {
      await connection.execute(
        `INSERT INTO social_links (platform, profile_url, is_enabled, updated_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           profile_url = VALUES(profile_url),
           is_enabled = VALUES(is_enabled),
           updated_by = VALUES(updated_by)`,
        [link.platform, link.url, link.enabled, req.user.id],
      );
    }
    await connection.commit();
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        next(rollbackError);
        return;
      }
    }
    next(error);
    return;
  } finally {
    connection?.release();
  }

  await logAdminAction(req.user.id, "update_social_links", "social_links", null, {
    platforms: parsed.data.links.map(({ platform, enabled }) => ({ platform, enabled })),
  });
  res.json({ links: sortLinks(parsed.data.links) });
});

export default router;
