import { Router } from "express";
const router = Router();
// TODO: define settings endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Settings endpoints not implemented" }));
export default router;
