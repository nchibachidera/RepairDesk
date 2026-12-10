import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { auditQuerySchema } from "../validators/audit.validator";

const TZ = "Africa/Lagos"; // fixed constant, not user input, so it is safe to place in the SQL text

export const listAuditLogs: RequestHandler = async (req, res) => {
  const { userId, action, entity, from, to, limit, offset } = auditQuerySchema.parse(req.query);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (userId) {
    params.push(userId);
    conditions.push(`a.user_id = $${params.length}`);
  }
  if (action) {
    params.push(action);
    conditions.push(`a.action = $${params.length}`);
  }
  if (entity) {
    params.push(entity);
    conditions.push(`a.entity = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`(a.created_at AT TIME ZONE '${TZ}')::date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`(a.created_at AT TIME ZONE '${TZ}')::date <= $${params.length}::date`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const countParams = [...params];
  params.push(limit, offset);

  const [list, count] = await Promise.all([
    pool.query(
      `SELECT a.id,
              a.user_id AS "userId",
              u.name AS "userName",
              a.action,
              a.entity,
              a.entity_id AS "entityId",
              a.details,
              a.created_at AS "createdAt"
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ${where}
       ORDER BY a.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    ),
    pool.query(`SELECT COUNT(*)::int AS n FROM audit_logs a ${where}`, countParams),
  ]);

  res.json({ logs: list.rows, total: count.rows[0].n });
};