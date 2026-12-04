import { pool } from "../db/pool";

export async function logAudit(
  userId: string | undefined,
  action: string,
  entity: string,
  entityId?: string,
  details?: Record<string, unknown>
) {
  await pool.query(
    `INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId ?? null, action, entity, entityId ?? null, details ? JSON.stringify(details) : null]
  );
}