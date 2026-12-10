import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import { getSettings, updateSettings } from "../controllers/settings.controller";

const router = Router();

router.get("/", authenticate, getSettings); // owner and staff
router.patch("/", authenticate, requireRole("owner"), updateSettings);

export default router;