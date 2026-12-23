import { randomBytes } from "node:crypto";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import express from "express";
import { Router } from "express";
import { z } from "zod";
import { optionalUser, requireUser, requireAdmin } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import {
  CLASS_RESOURCE_KEY_PATTERN,
  CLASS_RESOURCE_MAX_BYTES,
  inspectClassResourceFile,
} from "../class-resource-files.js";

const router = Router();
const classResourceStorageDir = config.classResourceStorageDir;
const resourceFileTypes = ["pdf", "document", "image", "video", "spreadsheet", "other"];

function toSqlDateTime(value) {
  return new Date(value).toISOString().slice(0, 19).replace("T", " ");
}

function parseId(value) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0
    ? Number(value)
    : null;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

async function canAccessPrivateClassContent(classId, user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const [[enrollment]] = await pool.execute(
    "SELECT id FROM class_enrollments WHERE class_id = ? AND user_id = ? LIMIT 1",
    [classId, user.id],
  );
  return Boolean(enrollment);
}

// ==================== CLASS RESOURCES ====================

// Public resources are visible to everyone; private resources require enrollment or admin access.
router.get("/:classId/resources", optionalUser, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "A valid class ID is required." });
      return;
    }

    let query = `SELECT
        id, title, description, file_type, file_url, file_name, file_size_mb,
        download_count, is_public, uploaded_by, created_at
       FROM class_resources
       WHERE class_id = ?`;
    const values = [classId];
    if (req.user?.role !== "admin") {
      if (req.user) {
        query += ` AND (is_public = TRUE OR EXISTS (
          SELECT 1 FROM class_enrollments
          WHERE class_enrollments.class_id = class_resources.class_id
            AND class_enrollments.user_id = ?
        ))`;
        values.push(req.user.id);
      } else {
        query += " AND is_public = TRUE";
      }
    }
    query += " ORDER BY created_at DESC";
    const [resources] = await pool.execute(query, values);

    res.json({ resources });
  } catch (error) {
    next(error);
  }
});

// Get resources for admin (includes private resources)
router.get("/:classId/resources/admin", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "A valid class ID is required." });
      return;
    }

    const [resources] = await pool.execute(
      `SELECT
        id, title, description, file_type, file_url, file_name, file_size_mb,
        download_count, is_public, uploaded_by, created_at
       FROM class_resources
       WHERE class_id = ?
       ORDER BY created_at DESC`,
      [classId]
    );

    res.json({ resources });
  } catch (error) {
    next(error);
  }
});

// Upload a resource to a class
router.post("/:classId/resources", requireUser, requireAdmin, async (req, res, next) => {
  const resourceSchema = z.object({
    title: z.string().trim().min(3).max(255),
    description: z.string().trim().max(5000).optional(),
    file_type: z.enum(resourceFileTypes),
    file_url: z.string().url().refine(isHttpUrl, "Only HTTP and HTTPS URLs are allowed."),
    file_size_mb: z.number().positive().optional(),
    is_public: z.boolean().optional().default(true),
  });

  const parsed = resourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid resource data" });
    return;
  }

  try {
    const classId = parseId(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "A valid class ID is required." });
      return;
    }
    const { title, description, file_type, file_url, file_size_mb, is_public } = parsed.data;

    // Verify class exists
    const [[classExists]] = await pool.execute(
      "SELECT id FROM classes WHERE id = ?",
      [classId]
    );

    if (!classExists) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    const [result] = await pool.execute(
      `INSERT INTO class_resources 
       (class_id, title, description, file_type, file_url, file_size_mb, is_public, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [classId, title, description || null, file_type, file_url, file_size_mb || null, is_public, req.user.id]
    );

    res.status(201).json({
      id: result.insertId,
      class_id: classId,
      title,
      description,
      file_type,
      file_url,
      file_size_mb,
      is_public,
      uploaded_by: req.user.id,
      download_count: 0,
      file_name: null,
      created_at: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

router.put(
  "/:classId/resources/upload",
  requireUser,
  requireAdmin,
  express.raw({ type: "*/*", limit: CLASS_RESOURCE_MAX_BYTES }),
  async (req, res, next) => {
    const classId = parseId(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "A valid class ID is required." });
      return;
    }

    const metadata = z.object({
      title: z.string().trim().min(3).max(255),
      description: z.string().trim().max(5000).optional(),
      is_public: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
      file_type: z.enum(resourceFileTypes),
      filename: z.string(),
    }).safeParse(req.query);
    if (!metadata.success) {
      res.status(400).json({ error: "A title, valid filename, and visibility setting are required." });
      return;
    }

    const contentType = req.get("content-type") ?? "";
    const inspected = inspectClassResourceFile(metadata.data.filename, contentType, req.body);
    if (!inspected || inspected.fileType !== metadata.data.file_type) {
      res.status(400).json({
        error: "Choose the matching file type and upload a supported, valid resource file (PDF, Office document, text/CSV, image, MP4, or WebM), up to 100 MB.",
      });
      return;
    }

    const fileKey = `${randomBytes(24).toString("hex")}${inspected.extension}`;
    const filePath = path.join(classResourceStorageDir, fileKey);
    try {
      const [[classExists]] = await pool.execute("SELECT id FROM classes WHERE id = ?", [classId]);
      if (!classExists) {
        res.status(404).json({ error: "Class not found." });
        return;
      }

      await mkdir(classResourceStorageDir, { recursive: true, mode: 0o700 });
      await writeFile(filePath, req.body, { flag: "wx", mode: 0o600 });
      let result;
      try {
        [result] = await pool.execute(
          `INSERT INTO class_resources
           (class_id, title, description, file_type, file_url, file_key, file_name, file_size_mb, is_public, uploaded_by)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
          [
            classId,
            metadata.data.title,
            metadata.data.description || null,
            inspected.fileType,
            fileKey,
            metadata.data.filename,
            Number((req.body.length / (1024 * 1024)).toFixed(2)),
            metadata.data.is_public,
            req.user.id,
          ],
        );
      } catch (error) {
        await unlink(filePath).catch((cleanupError) => console.error("Could not remove unreferenced class resource:", cleanupError));
        throw error;
      }

      res.status(201).json({
        id: result.insertId,
        class_id: classId,
        title: metadata.data.title,
        description: metadata.data.description,
        file_type: inspected.fileType,
        file_url: null,
        file_name: metadata.data.filename,
        file_size_mb: Number((req.body.length / (1024 * 1024)).toFixed(2)),
        is_public: metadata.data.is_public,
        uploaded_by: req.user.id,
        download_count: 0,
        created_at: new Date(),
      });
    } catch (error) {
      next(error);
    }
  },
);

// Update a resource
router.patch("/:classId/resources/:resourceId", requireUser, requireAdmin, async (req, res, next) => {
  const updateSchema = z.object({
    title: z.string().trim().min(3).max(255).optional(),
    description: z.string().trim().max(5000).optional(),
    is_public: z.boolean().optional(),
  });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid update data" });
    return;
  }

  try {
    const classId = parseId(req.params.classId);
    const resourceId = parseId(req.params.resourceId);
    if (!classId || !resourceId) {
      res.status(400).json({ error: "Valid class and resource IDs are required." });
      return;
    }
    const data = parsed.data;

    const fields = [];
    const values = [];

    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    });

    if (fields.length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }

    values.push(resourceId, classId);

    const [result] = await pool.execute(
      `UPDATE class_resources SET ${fields.join(", ")} WHERE id = ? AND class_id = ?`,
      values
    );

    if (!result.affectedRows) {
      const [[existing]] = await pool.execute(
        "SELECT id FROM class_resources WHERE id = ? AND class_id = ?",
        [resourceId, classId],
      );
      if (!existing) {
        res.status(404).json({ error: "Resource not found" });
        return;
      }
    }

    res.json({ success: true, id: resourceId });
  } catch (error) {
    next(error);
  }
});

router.put(
  "/:classId/resources/:resourceId/file",
  requireUser,
  requireAdmin,
  express.raw({ type: "*/*", limit: CLASS_RESOURCE_MAX_BYTES }),
  async (req, res, next) => {
    const classId = parseId(req.params.classId);
    const resourceId = parseId(req.params.resourceId);
    if (!classId || !resourceId) {
      res.status(400).json({ error: "Valid class and resource IDs are required." });
      return;
    }

    const metadata = z.object({ filename: z.string() }).safeParse(req.query);
    if (!metadata.success) {
      res.status(400).json({ error: "A valid filename is required." });
      return;
    }
    const inspected = inspectClassResourceFile(metadata.data.filename, req.get("content-type") ?? "", req.body);
    if (!inspected) {
      res.status(400).json({
        error: "Upload a supported, valid resource file (PDF, Office document, text/CSV, image, MP4, or WebM), up to 100 MB.",
      });
      return;
    }

    const fileKey = `${randomBytes(24).toString("hex")}${inspected.extension}`;
    const filePath = path.join(classResourceStorageDir, fileKey);
    try {
      const [[resource]] = await pool.execute(
        "SELECT file_key FROM class_resources WHERE id = ? AND class_id = ?",
        [resourceId, classId],
      );
      if (!resource) {
        res.status(404).json({ error: "Resource not found." });
        return;
      }

      await mkdir(classResourceStorageDir, { recursive: true, mode: 0o700 });
      await writeFile(filePath, req.body, { flag: "wx", mode: 0o600 });
      try {
        await pool.execute(
          `UPDATE class_resources
           SET file_url = NULL, file_key = ?, file_name = ?, file_type = ?, file_size_mb = ?
           WHERE id = ? AND class_id = ?`,
          [
            fileKey,
            metadata.data.filename,
            inspected.fileType,
            Number((req.body.length / (1024 * 1024)).toFixed(2)),
            resourceId,
            classId,
          ],
        );
      } catch (error) {
        await unlink(filePath).catch((cleanupError) => console.error("Could not remove unreferenced replacement resource:", cleanupError));
        throw error;
      }

      if (CLASS_RESOURCE_KEY_PATTERN.test(resource.file_key ?? "")) {
        await unlink(path.join(classResourceStorageDir, resource.file_key)).catch((error) => {
          if (error.code !== "ENOENT") console.error("Could not remove replaced class resource:", error);
        });
      }
      res.json({
        success: true,
        id: resourceId,
        file_name: metadata.data.filename,
        file_type: inspected.fileType,
        file_size_mb: Number((req.body.length / (1024 * 1024)).toFixed(2)),
      });
    } catch (error) {
      next(error);
    }
  },
);

// Delete a resource
router.delete("/:classId/resources/:resourceId", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    const resourceId = parseId(req.params.resourceId);
    if (!classId || !resourceId) {
      res.status(400).json({ error: "Valid class and resource IDs are required." });
      return;
    }

    const [[resource]] = await pool.execute(
      "SELECT file_key FROM class_resources WHERE id = ? AND class_id = ?",
      [resourceId, classId],
    );
    if (!resource) {
      res.status(404).json({ error: "Resource not found." });
      return;
    }
    const [result] = await pool.execute(
      "DELETE FROM class_resources WHERE id = ? AND class_id = ?",
      [resourceId, classId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Resource not found" });
      return;
    }
    if (CLASS_RESOURCE_KEY_PATTERN.test(resource.file_key ?? "")) {
      await unlink(path.join(classResourceStorageDir, resource.file_key)).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    }

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// Track a resource download and stream managed files only after checking access.
router.post("/:classId/resources/:resourceId/download", optionalUser, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    const resourceId = parseId(req.params.resourceId);
    if (!classId || !resourceId) {
      res.status(400).json({ error: "Valid class and resource IDs are required." });
      return;
    }

    const [[resource]] = await pool.execute(
      "SELECT file_url, file_key, file_name, is_public FROM class_resources WHERE id = ? AND class_id = ?",
      [resourceId, classId],
    );

    if (!resource) {
      res.status(404).json({ error: "Resource not found" });
      return;
    }

    if (!resource.is_public && !(await canAccessPrivateClassContent(classId, req.user))) {
      res.status(403).json({ error: "You must be enrolled in this class to access this resource." });
      return;
    }

    if (resource.file_key) {
      if (!CLASS_RESOURCE_KEY_PATTERN.test(resource.file_key)) {
        res.status(404).json({ error: "The uploaded resource is not available." });
        return;
      }
      const filePath = path.join(classResourceStorageDir, resource.file_key);
      try {
        await access(filePath);
      } catch (error) {
        if (error.code === "ENOENT") {
          res.status(404).json({ error: "The uploaded resource is not available." });
          return;
        }
        throw error;
      }
      await pool.execute(
        "UPDATE class_resources SET download_count = download_count + 1 WHERE id = ?",
        [resourceId],
      );
      res.download(filePath, resource.file_name ?? "class-resource", {
        headers: {
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }, (error) => {
        if (!error) return;
        if (error.code === "ENOENT" && !res.headersSent) {
          res.status(404).json({ error: "The uploaded resource is not available." });
          return;
        }
        if (res.headersSent) {
          console.error("Could not complete class resource download:", error);
          return;
        }
        next(error);
      });
      return;
    }

    if (!resource.file_url || !isHttpUrl(resource.file_url)) {
      res.status(404).json({ error: "The resource file is not available." });
      return;
    }
    await pool.execute(
      "UPDATE class_resources SET download_count = download_count + 1 WHERE id = ?",
      [resourceId]
    );

    res.json({ file_url: resource.file_url });
  } catch (error) {
    next(error);
  }
});

// ==================== LIVE STREAMS ====================

// Public livestreams are visible to everyone; private streams require enrollment or admin access.
router.get("/:classId/livestreams", optionalUser, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "A valid class ID is required." });
      return;
    }

    let query = `SELECT
        id, title, description, scheduled_start_at, scheduled_end_at,
        stream_url, stream_provider, stream_status, viewer_count,
        recording_available, recording_url, is_public, allow_comments,
        allow_q_and_a, created_at
       FROM class_livestreams
       WHERE class_id = ? AND stream_status <> 'cancelled'`;
    const values = [classId];
    if (req.user?.role !== "admin") {
      if (req.user) {
        query += ` AND (is_public = TRUE OR EXISTS (
          SELECT 1 FROM class_enrollments
          WHERE class_enrollments.class_id = class_livestreams.class_id
            AND class_enrollments.user_id = ?
        ))`;
        values.push(req.user.id);
      } else {
        query += " AND is_public = TRUE";
      }
    }
    query += " ORDER BY scheduled_start_at ASC";
    const [livestreams] = await pool.execute(
      query,
      values,
    );

    res.json({ livestreams });
  } catch (error) {
    next(error);
  }
});

// Get livestreams for admin (includes private)
router.get("/:classId/livestreams/admin", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const classId = parseInt(req.params.classId);

    const [livestreams] = await pool.execute(
      `SELECT 
        id, title, description, scheduled_start_at, scheduled_end_at,
        stream_url, stream_provider, stream_status, viewer_count, max_viewers,
        recording_available, recording_url, is_public, allow_comments,
        allow_q_and_a, created_at, created_by
       FROM class_livestreams
       WHERE class_id = ?
       ORDER BY scheduled_start_at DESC`,
      [classId]
    );

    res.json({ livestreams });
  } catch (error) {
    next(error);
  }
});

// Create a livestream
router.post("/:classId/livestreams", requireUser, requireAdmin, async (req, res, next) => {
  const livestreamSchema = z.object({
    title: z.string().trim().min(3).max(255),
    description: z.string().trim().optional(),
    scheduled_start_at: z.string().datetime(),
    scheduled_end_at: z.string().datetime(),
    stream_provider: z.enum(["youtube", "twitch", "custom", "jitsi", "zoom"]).optional().default("custom"),
    stream_url: z.string().url().optional(),
    stream_key: z.string().optional(),
    is_public: z.boolean().optional().default(true),
    allow_comments: z.boolean().optional().default(true),
    allow_q_and_a: z.boolean().optional().default(true),
    max_viewers: z.number().int().positive().optional(),
  });

  const parsed = livestreamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid livestream data",
      details: parsed.error.issues.map((issue) => `${issue.path.join(".") || "Livestream"}: ${issue.message}`),
    });
    return;
  }

  try {
    const classId = parseInt(req.params.classId);
    const {
      title,
      description,
      scheduled_start_at,
      scheduled_end_at,
      stream_provider,
      stream_url,
      stream_key,
      is_public,
      allow_comments,
      allow_q_and_a,
      max_viewers,
    } = parsed.data;

    // Verify class exists
    const [[classExists]] = await pool.execute(
      "SELECT id FROM classes WHERE id = ?",
      [classId]
    );

    if (!classExists) {
      res.status(404).json({ error: "Class not found" });
      return;
    }

    // Verify end time is after start time
    if (new Date(scheduled_end_at) <= new Date(scheduled_start_at)) {
      res.status(400).json({ error: "End time must be after start time" });
      return;
    }

    const [result] = await pool.execute(
      `INSERT INTO class_livestreams 
       (class_id, title, description, scheduled_start_at, scheduled_end_at,
        stream_provider, stream_url, stream_key, is_public, allow_comments,
        allow_q_and_a, max_viewers, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        classId,
        title,
        description || null,
        toSqlDateTime(scheduled_start_at),
        toSqlDateTime(scheduled_end_at),
        stream_provider,
        stream_url || null,
        stream_key || null,
        is_public,
        allow_comments,
        allow_q_and_a,
        max_viewers || null,
        req.user.id,
      ]
    );

    res.status(201).json({
      id: result.insertId,
      class_id: classId,
      title,
      description,
      scheduled_start_at,
      scheduled_end_at,
      stream_provider,
      stream_url,
      stream_status: "scheduled",
      viewer_count: 0,
      created_at: new Date(),
    });
  } catch (error) {
    next(error);
  }
});

// Update a livestream
router.patch("/:classId/livestreams/:livestreamId", requireUser, requireAdmin, async (req, res, next) => {
  const updateSchema = z.object({
    title: z.string().trim().min(3).max(255).optional(),
    description: z.string().trim().optional(),
    scheduled_start_at: z.string().datetime().optional(),
    scheduled_end_at: z.string().datetime().optional(),
    stream_url: z.string().url().optional(),
    stream_status: z.enum(["scheduled", "live", "ended", "cancelled"]).optional(),
    recording_available: z.boolean().optional(),
    recording_url: z.string().url().optional(),
    is_public: z.boolean().optional(),
    allow_comments: z.boolean().optional(),
    allow_q_and_a: z.boolean().optional(),
  });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid update data" });
    return;
  }

  try {
    const classId = parseInt(req.params.classId);
    const livestreamId = parseInt(req.params.livestreamId);
    const data = parsed.data;

    const fields = [];
    const values = [];

    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(
          key === "scheduled_start_at" || key === "scheduled_end_at"
            ? toSqlDateTime(value)
            : value,
        );
      }
    });

    if (fields.length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }

    values.push(livestreamId, classId);

    const [result] = await pool.execute(
      `UPDATE class_livestreams SET ${fields.join(", ")} WHERE id = ? AND class_id = ?`,
      values
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Livestream not found" });
      return;
    }

    res.json({ success: true, id: livestreamId });
  } catch (error) {
    next(error);
  }
});

// Delete a livestream
router.delete("/:classId/livestreams/:livestreamId", requireUser, requireAdmin, async (req, res, next) => {
  try {
    const classId = parseInt(req.params.classId);
    const livestreamId = parseInt(req.params.livestreamId);

    const [result] = await pool.execute(
      "DELETE FROM class_livestreams WHERE id = ? AND class_id = ?",
      [livestreamId, classId]
    );

    if (!result.affectedRows) {
      res.status(404).json({ error: "Livestream not found" });
      return;
    }

    res.json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
});

// Get livestream statistics
router.get("/:classId/livestreams/:livestreamId/stats", async (req, res, next) => {
  try {
    const livestreamId = parseInt(req.params.livestreamId);

    const [[stats]] = await pool.execute(
      `SELECT 
        id, stream_status, viewer_count,
        COUNT(DISTINCT CASE WHEN lv.user_id IS NOT NULL THEN lv.user_id END) as unique_viewers,
        ROUND(AVG(lv.watch_duration_seconds)) as avg_watch_duration,
        MAX(lv.watch_duration_seconds) as max_watch_duration,
        (SELECT COUNT(*) FROM livestream_comments WHERE livestream_id = ? AND is_deleted = FALSE) as total_comments,
        (SELECT COUNT(*) FROM livestream_questions WHERE livestream_id = ?) as total_questions,
        (SELECT COUNT(*) FROM livestream_questions WHERE livestream_id = ? AND answered_at IS NOT NULL) as answered_questions
       FROM class_livestreams cl
       LEFT JOIN livestream_viewers lv ON cl.id = lv.livestream_id
       WHERE cl.id = ?
       GROUP BY cl.id, cl.stream_status, cl.viewer_count`,
      [livestreamId, livestreamId, livestreamId, livestreamId]
    );

    res.json(stats || {});
  } catch (error) {
    next(error);
  }
});

// Join livestream (track viewer)
router.post("/:classId/livestreams/:livestreamId/join", requireUser, async (req, res, next) => {
  try {
    const classId = parseId(req.params.classId);
    const livestreamId = parseId(req.params.livestreamId);
    if (!classId || !livestreamId) {
      res.status(400).json({ error: "Valid class and livestream IDs are required." });
      return;
    }

    let accessQuery = `SELECT cl.id FROM class_livestreams cl
       WHERE cl.id = ? AND cl.class_id = ? AND cl.stream_status <> 'cancelled'`;
    const accessValues = [livestreamId, classId];
    if (req.user.role !== "admin") {
      accessQuery = `SELECT cl.id FROM class_livestreams cl
       WHERE cl.id = ? AND cl.class_id = ? AND cl.stream_status <> 'cancelled' AND (
         cl.is_public = TRUE OR EXISTS (
           SELECT 1 FROM class_enrollments
           WHERE class_enrollments.class_id = cl.class_id
             AND class_enrollments.user_id = ?
         )
       )`;
      accessValues.push(req.user.id);
    }
    const [[livestream]] = await pool.execute(accessQuery, accessValues);
    if (!livestream) {
      res.status(404).json({ error: "Livestream not found or unavailable." });
      return;
    }

    // Check if already viewing
    const [[existing]] = await pool.execute(
      `SELECT id FROM livestream_viewers 
       WHERE livestream_id = ? AND user_id = ? AND left_at IS NULL`,
      [livestreamId, req.user.id]
    );

    if (existing) {
      res.status(400).json({ error: "Already watching this livestream" });
      return;
    }

    const [result] = await pool.execute(
      `INSERT INTO livestream_viewers (livestream_id, user_id) VALUES (?, ?)`,
      [livestreamId, req.user.id]
    );

    res.status(201).json({ viewer_id: result.insertId });
  } catch (error) {
    next(error);
  }
});

// Leave livestream
router.post("/:classId/livestreams/:livestreamId/leave", requireUser, async (req, res, next) => {
  try {
    const livestreamId = parseInt(req.params.livestreamId);
    const { watch_duration_seconds } = req.body;

    const [result] = await pool.execute(
      `UPDATE livestream_viewers 
       SET left_at = NOW(), watch_duration_seconds = ?
       WHERE livestream_id = ? AND user_id = ? AND left_at IS NULL`,
      [watch_duration_seconds || 0, livestreamId, req.user.id]
    );

    res.json({ success: result.affectedRows > 0 });
  } catch (error) {
    next(error);
  }
});

export default router;
