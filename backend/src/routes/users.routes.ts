import { Router } from "express";
const router = Router();
// TODO: define users endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Users endpoints not implemented" }));
export default router;
