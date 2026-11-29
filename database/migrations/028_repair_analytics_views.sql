-- Repair analytics views for installations where migration 013 was partially applied.
-- discussion_threads uses created_by, as defined in migration 009.

CREATE OR REPLACE VIEW active_users_24h AS
SELECT
  u.id,
  u.name,
  COUNT(DISTINCT CASE WHEN dt.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dt.id END) as threads_created,
  COUNT(DISTINCT CASE WHEN dr.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dr.id END) as replies_created,
  COUNT(DISTINCT CASE WHEN dm.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dm.id END) as messages_sent,
  MAX(GREATEST(
    COALESCE(dt.created_at, '2000-01-01'),
    COALESCE(dr.created_at, '2000-01-01'),
    COALESCE(dm.created_at, '2000-01-01')
  )) as last_activity,
  (
    COUNT(DISTINCT CASE WHEN dt.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dt.id END) * 5 +
    COUNT(DISTINCT CASE WHEN dr.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dr.id END) * 3 +
    COUNT(DISTINCT CASE WHEN dm.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN dm.id END)
  ) as activity_score
FROM users u
LEFT JOIN discussion_threads dt ON u.id = dt.created_by
LEFT JOIN discussion_replies dr ON u.id = dr.user_id
LEFT JOIN direct_messages dm ON u.id = dm.sender_id
WHERE u.status = 'active'
GROUP BY u.id
HAVING activity_score > 0
ORDER BY activity_score DESC
LIMIT 100;

CREATE OR REPLACE VIEW community_engagement_timeline AS
SELECT
  activity_date,
  SUM(threads_posted) as threads_posted,
  SUM(replies_posted) as replies_posted,
  SUM(messages_sent) as messages_sent,
  COUNT(DISTINCT user_id) as active_users,
  (SUM(threads_posted) * 10 + SUM(replies_posted) * 5 + SUM(messages_sent)) as daily_engagement
FROM (
  SELECT DATE(created_at) as activity_date, created_by as user_id,
         1 as threads_posted, 0 as replies_posted, 0 as messages_sent
  FROM discussion_threads
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
  UNION ALL
  SELECT DATE(created_at), user_id, 0, 1, 0
  FROM discussion_replies
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
  UNION ALL
  SELECT DATE(created_at), sender_id, 0, 0, 1
  FROM direct_messages
  WHERE created_at > DATE_SUB(CURDATE(), INTERVAL 90 DAY)
) activity
GROUP BY activity_date
ORDER BY activity_date DESC;
