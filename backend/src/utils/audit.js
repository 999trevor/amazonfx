import { pool } from "../db.js";

/**
 * Log admin actions for audit trail
 * @param {number} adminUserId - ID of the admin performing the action
 * @param {string} action - Action performed (e.g., 'create_course', 'delete_user')
 * @param {string} entityType - Type of entity (e.g., 'course', 'user', 'payment')
 * @param {number|null} entityId - ID of the affected entity
 * @param {object|null} details - Additional details as JSON
 * @param {string|null} ipAddress - IP address of the admin
 * @param {string|null} userAgent - User agent string
 */
export async function logAdminAction(
  adminUserId,
  action,
  entityType,
  entityId = null,
  details = null,
  ipAddress = null,
  userAgent = null
) {
  try {
    await pool.execute(
      `INSERT INTO admin_audit_log 
       (admin_user_id, action, entity_type, entity_id, details, ip_address, user_agent) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        adminUserId,
        action,
        entityType,
        entityId,
        details ? JSON.stringify(details) : null,
        ipAddress,
        userAgent,
      ]
    );
  } catch (error) {
    console.error("Failed to log admin action:", error);
    // Don't throw - logging failure shouldn't break the main operation
  }
}

/**
 * Get audit log with filters
 */
export async function getAuditLog(filters = {}) {
  const { adminUserId, action, entityType, startDate, endDate, page = 1, limit = 50 } = filters;
  const offset = (page - 1) * limit;
  
  let query = `
    SELECT 
      al.*,
      u.name as admin_name,
      u.email as admin_email
    FROM admin_audit_log al
    JOIN users u ON al.admin_user_id = u.id
    WHERE 1=1
  `;
  
  const params = [];
  
  if (adminUserId) {
    query += ` AND al.admin_user_id = ?`;
    params.push(adminUserId);
  }
  
  if (action) {
    query += ` AND al.action = ?`;
    params.push(action);
  }
  
  if (entityType) {
    query += ` AND al.entity_type = ?`;
    params.push(entityType);
  }
  
  if (startDate) {
    query += ` AND al.created_at >= ?`;
    params.push(startDate);
  }
  
  if (endDate) {
    query += ` AND al.created_at <= ?`;
    params.push(endDate);
  }
  
  query += ` ORDER BY al.created_at DESC LIMIT ? OFFSET ?`;
  params.push(limit, offset);
  
  const [results] = await pool.execute(query, params);
  
  // Get total count
  let countQuery = `SELECT COUNT(*) as total FROM admin_audit_log WHERE 1=1`;
  const countParams = [];
  
  if (adminUserId) {
    countQuery += ` AND admin_user_id = ?`;
    countParams.push(adminUserId);
  }
  if (action) {
    countQuery += ` AND action = ?`;
    countParams.push(action);
  }
  if (entityType) {
    countQuery += ` AND entity_type = ?`;
    countParams.push(entityType);
  }
  if (startDate) {
    countQuery += ` AND created_at >= ?`;
    countParams.push(startDate);
  }
  if (endDate) {
    countQuery += ` AND created_at <= ?`;
    countParams.push(endDate);
  }
  
  const [[{ total }]] = await pool.execute(countQuery, countParams);
  
  return {
    logs: results,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}
