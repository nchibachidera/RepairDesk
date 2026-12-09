import { RequestHandler } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import { passwordSchema } from "../validators/users.validator";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: passwordSchema,
});

// Compared against when the email does not exist, so response time looks the same either way
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

function signToken(user: { id: string; name: string; role: string }) {
  return jwt.sign({ role: user.role, name: user.name }, env.jwtSecret, {
    subject: user.id,
    expiresIn: "8h",
  });
}

export const login: RequestHandler = async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const { rows } = await pool.query(
    "SELECT id, name, email, role, password_hash, active FROM users WHERE lower(email) = lower($1)",
    [email]
  );
  const user = rows[0];

  const passwordOk = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !user.active || !passwordOk) {
    await logAudit(user?.id, "login_failed", "user", user?.id, { email });
    throw new AppError(401, "The email or password is incorrect.");
  }

  await logAudit(user.id, "login", "user", user.id);
  res.json({
    token: signToken(user),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
};

export const me: RequestHandler = async (req, res) => {
  const { rows } = await pool.query(
    "SELECT id, name, email, role FROM users WHERE id = $1 AND active = TRUE",
    [req.user!.id]
  );
  if (!rows[0]) throw new AppError(401, "Account not found or deactivated");
  res.json({ user: rows[0] });
};

export const changePassword: RequestHandler = async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

  const { rows } = await pool.query(
    "SELECT id, name, role, password_hash FROM users WHERE id = $1",
    [req.user!.id]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new AppError(400, "Current password is incorrect");
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, "The new password must be different from the current one");
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await pool.query(
    "UPDATE users SET password_hash = $1, password_changed_at = now() WHERE id = $2",
    [hash, user.id]
  );
  await logAudit(user.id, "change_password", "user", user.id);

  // Every older token is now invalid, so hand back a fresh one for this session
  res.json({ token: signToken(user) });
};