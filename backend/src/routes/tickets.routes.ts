import { Router } from "express";
const router = Router();
// TODO: define tickets endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Tickets endpoints not implemented" }));
export default router;
