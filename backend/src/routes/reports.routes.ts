import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import { dashboard, report } from "../controllers/reports.controller";

const router = Router();

router.get("/dashboard", authenticate, dashboard);
router.get("/reports", authenticate, requireRole("owner"), report);

export default router;