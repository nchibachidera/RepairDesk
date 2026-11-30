import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError.js";
import { env } from "../config/env.js";

export function errorHandler(
  error: unknown, _req: Request, res: Response, _next: NextFunction
) {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  console.error(error);
  return res.status(500).json({
    message: "Internal server error",
    ...(env.NODE_ENV === "development" && error instanceof Error
      ? { detail: error.message } : {}),
  });
}
