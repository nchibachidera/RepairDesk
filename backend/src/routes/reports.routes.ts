import { Router } from "express";
const router = Router();
// TODO: define reports endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Reports endpoints not implemented" }));
export default router;
