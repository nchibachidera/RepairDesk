import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import { createSale, getSale, listSales, voidSale } from "../controllers/sales.controller";

const router = Router();

router.use(authenticate);

router.get("/", listSales);
router.get("/:id", getSale);
router.post("/", createSale);
router.post("/:id/void", requireRole("owner"), voidSale);

export default router;