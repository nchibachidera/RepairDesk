import { Router } from "express";
const router = Router();
// TODO: define sales endpoints and connect controller methods.
router.get("/", (_req, res) => res.status(501).json({ message: "Sales endpoints not implemented" }));
export default router;
