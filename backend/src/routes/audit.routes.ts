import { Router } from "express";
const router = Router();
// TODO: define audit endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Audit endpoints not implemented" }));
export default router;
