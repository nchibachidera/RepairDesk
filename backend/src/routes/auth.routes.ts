import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { loginLimiter, passwordLimiter } from "../middleware/rateLimit";
import { login, me, changePassword } from "../controllers/auth.controller";

const router = Router();

router.post("/login", loginLimiter, login);
router.get("/me", authenticate, me);
router.post("/change-password", authenticate, passwordLimiter, changePassword);

export default router;