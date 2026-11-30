import { Router } from "express";
const router = Router();
// TODO: define products endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Products endpoints not implemented" }));
export default router;
