import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { pool } from "../db/pool";
import { AppError } from "../utils/appError";

export interface AuthUser {
  id: string;
  role: "owner" | "staff";
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new AppError(401, "Not authenticated");

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(header.slice(7), env.jwtSecret) as jwt.JwtPayload;
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }

  // Check the database on every request, so deactivation, role changes and
  // password resets take effect immediately instead of when the token expires
  const { rows } = await pool.query(
    "SELECT id, name, role, active, password_changed_at FROM users WHERE id = $1",
    [payload.sub]
  );
  const user = rows[0];
  if (!user || !user.active) throw new AppError(401, "Account not found or deactivated");

  const changedAt = Math.floor(new Date(user.password_changed_at).getTime() / 1000);
  if (payload.iat && changedAt > payload.iat) {
    throw new AppError(401, "Your password was changed. Please log in again");
  }

  req.user = { id: user.id, role: user.role, name: user.name };
  next();
}