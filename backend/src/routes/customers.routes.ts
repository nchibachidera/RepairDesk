import { Router } from "express";
const router = Router();
// TODO: define customers endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Customers endpoints not implemented" }));
export default router;
