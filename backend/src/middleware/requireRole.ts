import { Request, Response, NextFunction } from "express";
import { AuthUser } from "./auth";
import { AppError } from "../utils/appError";

export const requireRole =
  (...roles: AuthUser["role"][]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new AppError(403, "You do not have permission to do this");
    }
    next();
  };
