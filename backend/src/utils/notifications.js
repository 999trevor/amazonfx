import { pool } from "../db.js";

const preferenceByType = {
  comment: "notify_comments",
  reaction: "notify_reactions",
  follow: "notify_follows",
  reply: "notify_thread_replies",
  thread_reply: "notify_thread_replies",
  mention: "notify_mentions",
  solution: "notify_solutions",
  message: "notify_messages",
  announcement: "notify_announcements",
  signal: "notify_signals",
  support: "notify_support",
};

export async function createNotification(
  userId,
  type,
  relatedId,
  relatedType,
  title,
  message = null,
  actorId = null,
) {
  const preference = preferenceByType[type];
  if (!preference || (actorId !== null && String(userId) === String(actorId))) return null;

  try {
    const [result] = await pool.execute(
      `INSERT INTO notifications
        (user_id, actor_id, type, related_id, related_type, title, message)
       SELECT u.id, ?, ?, ?, ?, ?, ?
       FROM users u
       LEFT JOIN user_notification_preferences pref ON pref.user_id = u.id
       WHERE u.id = ? AND COALESCE(pref.${preference}, TRUE) = TRUE`,
      [actorId, type, relatedId, relatedType, title, message, userId],
    );
    return result.affectedRows ? result.insertId : null;
  } catch (error) {
    console.error("Failed to create notification:", error);
    return null;
  }
}

export async function createMemberAnnouncement({
  actorId,
  title,
  message,
}) {
  const [result] = await pool.execute(
    `INSERT INTO notifications
      (user_id, actor_id, type, related_id, related_type, title, message)
     SELECT u.id, ?, 'announcement', NULL, 'announcement', ?, ?
     FROM users u
     LEFT JOIN user_notification_preferences pref ON pref.user_id = u.id
     WHERE u.role = 'member'
       AND u.status = 'active'
       AND COALESCE(pref.notify_announcements, TRUE) = TRUE`,
    [actorId, title, message],
  );
  return result.affectedRows;
}

export async function createNotificationForMembers(
  type,
  relatedId,
  relatedType,
  title,
  message = null,
  actorId = null,
) {
  const preference = preferenceByType[type];
  if (!preference) throw new TypeError("Unsupported member notification type.");
  const [result] = await pool.execute(
    `INSERT INTO notifications
      (user_id, actor_id, type, related_id, related_type, title, message)
     SELECT u.id, ?, ?, ?, ?, ?, ?
     FROM users u
     LEFT JOIN user_notification_preferences pref ON pref.user_id = u.id
     WHERE u.role = 'member'
       AND u.status = 'active'
       AND COALESCE(pref.${preference}, TRUE) = TRUE
       AND (? IS NULL OR u.id <> ?)`,
    [actorId, type, relatedId, relatedType, title, message, actorId, actorId],
  );
  return result.affectedRows;
}

export async function createNotificationForUsers(
  userIds,
  type,
  relatedId,
  relatedType,
  title,
  message = null,
  actorId = null,
) {
  const uniqueIds = [...new Set(userIds.map((id) => String(id)))].filter(
    (id) => actorId === null || id !== String(actorId),
  );
  if (!uniqueIds.length) return;

  await Promise.all(uniqueIds.map((userId) => (
    createNotification(userId, type, relatedId, relatedType, title, message, actorId)
  )));
}
