import { pool } from "../db.js";

export async function findActivePostingBan(userId, executor = pool) {
  const [[ban]] = await executor.execute(
    `SELECT id FROM user_post_bans
     WHERE user_id = ? AND (expires_at IS NULL OR expires_at > NOW())
     LIMIT 1`,
    [userId],
  );
  return ban;
}
