import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import { listAuditLogs } from "../controllers/audit.controller";

const router = Router();

router.get("/", authenticate, requireRole("owner"), listAuditLogs);

export default router;