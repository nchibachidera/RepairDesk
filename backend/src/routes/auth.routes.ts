import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { loginLimiter } from "../middleware/rateLimit";
import { login, me } from "../controllers/auth.controller";

const router = Router();
router.post("/login", loginLimiter, login);
router.get("/me", authenticate, me);

export default router;
