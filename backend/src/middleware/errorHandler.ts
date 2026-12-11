import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/appError";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: "Route not found" });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const type = typeof err === "object" && err !== null ? (err as { type?: string }).type : undefined;
  if (type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body is not valid JSON" });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({ error: "Request body is too large" });
    return;
  }
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "23503") {
      res.status(400).json({ error: "A referenced record does not exist" });
      return;
    }
    if (code === "23505") {
      res.status(409).json({ error: "A record with this value already exists" });
      return;
    }
    if (code === "23514") {
      res.status(400).json({ error: "A value is outside the allowed range" });
      return;
    }
    if (code === "22P02") {
      res.status(400).json({ error: "Invalid value in request" });
      return;
    }
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
}