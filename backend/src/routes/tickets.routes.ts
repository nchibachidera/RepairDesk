import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  listTickets,
  getTicket,
  createTicket,
  updateTicket,
  updateTicketStatus,
} from "../controllers/tickets.controller";

const router = Router();

router.use(authenticate);

router.get("/", listTickets);
router.get("/:id", getTicket);
router.post("/", createTicket);
router.patch("/:id", updateTicket);
router.patch("/:id/status", updateTicketStatus);

export default router;
