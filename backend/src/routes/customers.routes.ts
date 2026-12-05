import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
} from "../controllers/customers.controller";

const router = Router();

router.use(authenticate); // every customer route needs a logged-in user

router.get("/", listCustomers);
router.get("/:id", getCustomer);
router.post("/", createCustomer);
router.patch("/:id", updateCustomer);

export default router;