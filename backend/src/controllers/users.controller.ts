import { RequestHandler } from "express";
import bcrypt from "bcrypt";
import { pool } from "../db/pool";
import { withTransaction } from "../db/transaction";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import {
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  idParamSchema,
} from "../validators/users.validator";

const COLUMNS = `id, name, email, role, active, created_at AS "createdAt"`;

// Keys come from the zod schema, never from raw user input
const COLUMN_MAP = { name: "name", email: "email", role: "role", active: "active" } as const;

export const listUsers: RequestHandler = async (_req, res) => {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM users ORDER BY name ASC`);
  res.json({ users: rows });
};

// Just names, for the "assigned technician" dropdown. Any logged-in user can read it.
export const userOptions: RequestHandler = async (_req, res) => {
  const { rows } = await pool.query("SELECT id, name FROM users WHERE active = TRUE ORDER BY name ASC");
  res.json({ users: rows });
};

export const createUser: RequestHandler = async (req, res) => {
  const data = createUserSchema.parse(req.body);
  const hash = await bcrypt.hash(data.password, 12);

  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS}`,
    [data.name, data.email, hash, data.role]
  );
  await logAudit(req.user!.id, "create", "user", rows[0].id, {
    name: rows[0].name,
    email: rows[0].email,
    role: rows[0].role,
  });
  res.status(201).json({ user: rows[0] });
};

export const updateUser: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const data = updateUserSchema.parse(req.body);

  const user = await withTransaction(async (client) => {
    // Lock every active owner first, so two owners cannot demote each other at the same moment
    await client.query(
      "SELECT id FROM users WHERE role = 'owner' AND active = TRUE ORDER BY id FOR UPDATE"
    );

    const target = await client.query("SELECT role, active FROM users WHERE id = $1", [id]);
    if (!target.rows[0]) throw new AppError(404, "User not found");
    const before = target.rows[0];

    const losesOwnerAccess =
      before.role === "owner" &&
      before.active &&
      ((data.role !== undefined && data.role !== "owner") || data.active === false);

    if (losesOwnerAccess) {
      const others = await client.query(
        "SELECT COUNT(*)::int AS n FROM users WHERE role = 'owner' AND active = TRUE AND id <> $1",
        [id]
      );
      if (others.rows[0].n === 0) {
        throw new AppError(409, "There must always be at least one active owner");
      }
    }

    const entries = Object.entries(data).filter(([, v]) => v !== undefined) as [
      keyof typeof COLUMN_MAP,
      unknown,
    ][];
    const setClause = entries.map(([key], i) => `${COLUMN_MAP[key]} = $${i + 1}`).join(", ");
    const updated = await client.query(
      `UPDATE users SET ${setClause} WHERE id = $${entries.length + 1} RETURNING ${COLUMNS}`,
      [...entries.map(([, v]) => v), id]
    );

    const details: Record<string, unknown> = { fields: entries.map(([key]) => key) };
    if (data.role !== undefined) details.role = { from: before.role, to: data.role };
    if (data.active !== undefined) details.active = { from: before.active, to: data.active };
    await logAudit(req.user!.id, "update", "user", id, details, client);

    return updated.rows[0];
  });

  res.json({ user });
};

export const resetPassword: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { newPassword } = resetPasswordSchema.parse(req.body);

  const hash = await bcrypt.hash(newPassword, 12);
  const result = await pool.query(
    "UPDATE users SET password_hash = $1, password_changed_at = now() WHERE id = $2 RETURNING id",
    [hash, id]
  );
  if (!result.rows[0]) throw new AppError(404, "User not found");

  await logAudit(req.user!.id, "reset_password", "user", id);
  res.status(204).send();
};