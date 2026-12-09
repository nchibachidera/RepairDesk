import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { requireRole } from "../middleware/requireRole";
import {
  listUsers,
  userOptions,
  createUser,
  updateUser,
  resetPassword,
} from "../controllers/users.controller";

const router = Router();

router.use(authenticate);

router.get("/options", userOptions); // any logged-in user, names only
router.get("/", requireRole("owner"), listUsers);
router.post("/", requireRole("owner"), createUser);
router.patch("/:id", requireRole("owner"), updateUser);
router.post("/:id/reset-password", requireRole("owner"), resetPassword);

export default router;