import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  restockProduct,
  adjustStock,
  listMovements,
} from "../controllers/products.controller";

const router = Router();

router.use(authenticate);

router.get("/", listProducts);
router.get("/movements", listMovements); // must stay above "/:id"
router.get("/:id", getProduct);

router.post("/", requireRole("owner"), createProduct);
router.patch("/:id", requireRole("owner"), updateProduct);
router.post("/:id/restock", restockProduct); // owner and staff
router.post("/:id/adjust", requireRole("owner"), adjustStock);

export default router;
