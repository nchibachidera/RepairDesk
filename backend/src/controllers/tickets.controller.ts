import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import {
  createTicketSchema,
  updateTicketSchema,
  updateStatusSchema,
  idParamSchema,
  listQuerySchema,
} from "../validators/tickets.validator";

const TICKET_SELECT = `
  SELECT
    t.id,
    t.ticket_no AS "ticketNo",
    t.customer_id AS "customerId",
    c.name AS "customerName",
    c.phone AS "customerPhone",
    t.device_brand AS "deviceBrand",
    t.device_model AS "deviceModel",
    t.imei,
    t.reported_fault AS "reportedFault",
    t.accessories_left AS "accessoriesLeft",
    t.status,
    t.priority,
    t.estimated_cost::float8 AS "estimatedCost",
    COALESCE(p.paid, 0)::float8 AS "totalPaid",
    (t.estimated_cost - COALESCE(p.paid, 0))::float8 AS balance,
    t.technician_id AS "technicianId",
    u.name AS "technicianName",
    t.notes,
    t.date_in AS "dateIn",
    t.expected_date AS "expectedDate",
    t.date_out AS "dateOut"
  FROM tickets t
  JOIN customers c ON c.id = t.customer_id
  LEFT JOIN users u ON u.id = t.technician_id
  LEFT JOIN (
    SELECT ticket_id, SUM(amount) AS paid FROM payments GROUP BY ticket_id
  ) p ON p.ticket_id = t.id
`;

// Only these fields can be edited. Keys come from the zod schema, never from raw user input.
const COLUMN_MAP = {
  deviceBrand: "device_brand",
  deviceModel: "device_model",
  imei: "imei",
  reportedFault: "reported_fault",
  accessoriesLeft: "accessories_left",
  priority: "priority",
  estimatedCost: "estimated_cost",
  technicianId: "technician_id",
  notes: "notes",
  expectedDate: "expected_date",
} as const;

const TRANSITIONS: Record<string, string[]> = {
  received: ["diagnosing", "repaired", "cancelled"],
  diagnosing: ["awaiting_parts", "repaired", "cancelled"],
  awaiting_parts: ["diagnosing", "repaired", "cancelled"],
  repaired: ["collected"],
  collected: [],
  cancelled: [],
};

const CLOSED = ["collected", "cancelled"];

export async function fetchTicket(id: string) {
  const { rows } = await pool.query(`${TICKET_SELECT} WHERE t.id = $1`, [id]);
  if (!rows[0]) throw new AppError(404, "Ticket not found");
  return rows[0];
}

export const listTickets: RequestHandler = async (req, res) => {
  const { status, priority, search, limit, offset } = listQuerySchema.parse(req.query);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (status) {
    params.push(status);
    conditions.push(`t.status = $${params.length}`);
  }
  if (priority) {
    params.push(priority);
    conditions.push(`t.priority = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const n = params.length;
    conditions.push(
      `(t.ticket_no ILIKE $${n} OR c.name ILIKE $${n} OR c.phone ILIKE $${n}
        OR t.device_model ILIKE $${n} OR t.imei ILIKE $${n})`
    );
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit, offset);

  const { rows } = await pool.query(
    `${TICKET_SELECT} ${where}
     ORDER BY t.date_in DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ tickets: rows });
};

export const getTicket: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ ticket: await fetchTicket(id) });
};

export const createTicket: RequestHandler = async (req, res) => {
  const data = createTicketSchema.parse(req.body);

  const customer = await pool.query("SELECT id FROM customers WHERE id = $1", [data.customerId]);
  if (!customer.rows[0]) throw new AppError(400, "Customer does not exist");

  const { rows } = await pool.query(
    `INSERT INTO tickets
       (customer_id, device_brand, device_model, imei, reported_fault, accessories_left,
        priority, estimated_cost, technician_id, notes, expected_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      data.customerId,
      data.deviceBrand,
      data.deviceModel,
      data.imei ?? null,
      data.reportedFault,
      data.accessoriesLeft ?? null,
      data.priority ?? "normal",
      data.estimatedCost ?? 0,
      data.technicianId ?? null,
      data.notes ?? null,
      data.expectedDate ?? null,
    ]
  );

  const ticket = await fetchTicket(rows[0].id);
  await logAudit(req.user!.id, "create", "ticket", ticket.id, { ticketNo: ticket.ticketNo });
  res.status(201).json({ ticket });
};

export const updateTicket: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const data = updateTicketSchema.parse(req.body);

  const current = await pool.query("SELECT status FROM tickets WHERE id = $1", [id]);
  if (!current.rows[0]) throw new AppError(404, "Ticket not found");
  if (CLOSED.includes(current.rows[0].status)) {
    throw new AppError(409, "Closed tickets cannot be edited");
  }

  if (data.estimatedCost !== undefined) {
    const paid = await pool.query(
      "SELECT COALESCE(SUM(amount), 0)::float8 AS paid FROM payments WHERE ticket_id = $1",
      [id]
    );
    if (data.estimatedCost < paid.rows[0].paid) {
      throw new AppError(409, "Estimated cost cannot be lower than the amount already paid");
    }
  }

  const entries = Object.entries(data).filter(([, v]) => v !== undefined) as [
    keyof typeof COLUMN_MAP,
    unknown,
  ][];
  const setClause = entries.map(([key], i) => `${COLUMN_MAP[key]} = $${i + 1}`).join(", ");

  await pool.query(`UPDATE tickets SET ${setClause} WHERE id = $${entries.length + 1}`, [
    ...entries.map(([, v]) => v),
    id,
  ]);

  await logAudit(req.user!.id, "update", "ticket", id, { fields: entries.map(([key]) => key) });
  res.json({ ticket: await fetchTicket(id) });
};

export const updateTicketStatus: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { status: next } = updateStatusSchema.parse(req.body);

  const current = await pool.query("SELECT status FROM tickets WHERE id = $1", [id]);
  if (!current.rows[0]) throw new AppError(404, "Ticket not found");
  const from: string = current.rows[0].status;

  if (!TRANSITIONS[from].includes(next)) {
    throw new AppError(409, `A ticket cannot move from "${from}" to "${next}"`);
  }

  if (next === "collected") {
    const check = await pool.query(
      `SELECT (t.estimated_cost - COALESCE(
                (SELECT SUM(amount) FROM payments WHERE ticket_id = t.id), 0)) > 0 AS owing
       FROM tickets t WHERE t.id = $1`,
      [id]
    );
    if (check.rows[0].owing) {
      throw new AppError(409, "The balance must be fully paid before the device is collected");
    }
  }

  // The WHERE clause includes the old status, so two people changing it at once cannot both win
  const result = await pool.query(
    `UPDATE tickets
     SET status = $1::text,
         date_out = CASE WHEN $1::text = 'collected' THEN now() ELSE date_out END
     WHERE id = $2 AND status = $3
     RETURNING id`,
    [next, id, from]
  );
  if (!result.rows[0]) throw new AppError(409, "The ticket was changed by someone else. Refresh and try again");

  await logAudit(req.user!.id, "status_change", "ticket", id, { from, to: next });
  res.json({ ticket: await fetchTicket(id) });
};