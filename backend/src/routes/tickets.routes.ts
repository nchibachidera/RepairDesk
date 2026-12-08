import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  listTickets,
  getTicket,
  createTicket,
  updateTicket,
  updateTicketStatus,
} from "../controllers/tickets.controller";
import {
  listParts,
  addPart,
  removePart,
  listPayments,
  addPayment,
} from "../controllers/ticketItems.controller";

const router = Router();

router.use(authenticate);

router.get("/", listTickets);
router.get("/:id", getTicket);
router.post("/", createTicket);
router.patch("/:id", updateTicket);
router.patch("/:id/status", updateTicketStatus);

router.get("/:id/parts", listParts);
router.post("/:id/parts", addPart);
router.delete("/:id/parts/:partId", removePart);

router.get("/:id/payments", listPayments);
router.post("/:id/payments", addPayment);

export default router;