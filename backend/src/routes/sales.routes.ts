import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { createSale, getSale, listSales } from "../controllers/sales.controller";

const router = Router();

router.use(authenticate);

router.get("/", listSales);
router.get("/:id", getSale);
router.post("/", createSale);

export default router;
