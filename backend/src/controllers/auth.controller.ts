import { RequestHandler } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { AppError } from "../utils/appError";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const login: RequestHandler = async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const { rows } = await pool.query(
    "SELECT id, name, email, role, password_hash, active FROM users WHERE lower(email) = lower($1)",
    [email]
  );
  const user = rows[0];
  const valid = user && user.active && (await bcrypt.compare(password, user.password_hash));
  if (!valid) throw new AppError(401, "The email or password is incorrect.");

  const token = jwt.sign({ role: user.role, name: user.name }, env.jwtSecret, {
    subject: user.id,
    expiresIn: "8h",
  });

  res.json({
    token,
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