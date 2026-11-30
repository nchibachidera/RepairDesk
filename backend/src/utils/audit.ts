import { pool } from "../db/pool.js";

/**
 * Adapt table/column names to your existing migration before calling this.
 */
export async function writeAuditLog(
  _actorId: string,
  _action: string,
  _entityType: string,
  _entityId?: string,
  _metadata?: Record<string, unknown>,
) {
  throw new Error("Implement writeAuditLog using the audit table in your migration.");
  // Example pattern once schema is confirmed:
  // await pool.query("INSERT INTO audit_logs (...) VALUES (...)", [...]);
}
