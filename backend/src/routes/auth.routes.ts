import { Router } from "express";
const router = Router();
// TODO: connect login, registration/invitation, and current-user controllers.
router.get("/", (_req, res) => res.status(501).json({ message: "Auth endpoints not implemented" }));
export default router;
