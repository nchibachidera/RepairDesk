import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { withTransaction } from "../db/transaction";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import { fetchTicket } from "./tickets.controller";
import {
  ticketIdParam,
  partParams,
  addPartSchema,
  addPaymentSchema,
} from "../validators/ticketItems.validator";

const CLOSED = ["collected", "cancelled"];

export const listParts: RequestHandler = async (req, res) => {
  const { id } = ticketIdParam.parse(req.params);
  await fetchTicket(id); // 404 if the ticket does not exist

  const { rows } = await pool.query(
    `SELECT tp.id,
            tp.product_id AS "productId",
            p.name AS "productName",
            p.sku,
            tp.quantity,
            tp.unit_price::float8 AS "unitPrice",
            (tp.quantity * tp.unit_price)::float8 AS "lineTotal"
     FROM ticket_parts tp
     JOIN products p ON p.id = tp.product_id
     WHERE tp.ticket_id = $1
     ORDER BY p.name`,
    [id]
  );
  res.json({ parts: rows });
};

export const addPart: RequestHandler = async (req, res) => {
  const { id } = ticketIdParam.parse(req.params);
  const { productId, quantity } = addPartSchema.parse(req.body);

  const part = await withTransaction(async (client) => {
    const ticket = await client.query(
      "SELECT ticket_no, status FROM tickets WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!ticket.rows[0]) throw new AppError(404, "Ticket not found");
    if (CLOSED.includes(ticket.rows[0].status)) {
      throw new AppError(409, "Parts cannot be added to a closed ticket");
    }

    // The WHERE clause stops stock from ever going below zero
    const updated = await client.query(
      `UPDATE products SET stock_qty = stock_qty - $1
       WHERE id = $2 AND active = TRUE AND stock_qty >= $1
       RETURNING selling_price AS price`,
      [quantity, productId]
    );
    if (!updated.rows[0]) {
      const product = await client.query("SELECT active FROM products WHERE id = $1", [productId]);
      if (!product.rows[0] || !product.rows[0].active) {
        throw new AppError(404, "Product not found or inactive");
      }
      throw new AppError(409, "Not enough stock");
    }

    const inserted = await client.query(
      `INSERT INTO ticket_parts (ticket_id, product_id, quantity, unit_price)
       VALUES ($1, $2, $3, $4)
       RETURNING id, product_id AS "productId", quantity, unit_price::float8 AS "unitPrice"`,
      [id, productId, quantity, updated.rows[0].price]
    );

    await client.query(
      `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
       VALUES ($1, 'repair_use', $2, $3, $4)`,
      [productId, -quantity, ticket.rows[0].ticket_no, req.user!.id]
    );
    await logAudit(
      req.user!.id,
      "add_part",
      "ticket",
      id,
      { productId, quantity, ticketNo: ticket.rows[0].ticket_no },
      client
    );
    return inserted.rows[0];
  });

  res.status(201).json({ part });
};

export const removePart: RequestHandler = async (req, res) => {
  const { id, partId } = partParams.parse(req.params);

  await withTransaction(async (client) => {
    const ticket = await client.query(
      "SELECT ticket_no, status FROM tickets WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!ticket.rows[0]) throw new AppError(404, "Ticket not found");
    if (CLOSED.includes(ticket.rows[0].status)) {
      throw new AppError(409, "Parts cannot be removed from a closed ticket");
    }

    const removed = await client.query(
      "DELETE FROM ticket_parts WHERE id = $1 AND ticket_id = $2 RETURNING product_id, quantity",
      [partId, id]
    );
    if (!removed.rows[0]) throw new AppError(404, "Part not found on this ticket");
    const { product_id: productId, quantity } = removed.rows[0];

    await client.query("UPDATE products SET stock_qty = stock_qty + $1 WHERE id = $2", [
      quantity,
      productId,
    ]);
    await client.query(
      `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
       VALUES ($1, 'repair_use', $2, $3, $4)`,
      [productId, quantity, `Removed from ${ticket.rows[0].ticket_no}`, req.user!.id]
    );
    await logAudit(
      req.user!.id,
      "remove_part",
      "ticket",
      id,
      { productId, quantity, ticketNo: ticket.rows[0].ticket_no },
      client
    );
  });

  res.status(204).send();
};

export const listPayments: RequestHandler = async (req, res) => {
  const { id } = ticketIdParam.parse(req.params);
  await fetchTicket(id);

  const { rows } = await pool.query(
    `SELECT p.id,
            p.amount::float8 AS amount,
            p.method,
            u.name AS "receivedBy",
            p.created_at AS "createdAt"
     FROM payments p
     LEFT JOIN users u ON u.id = p.created_by
     WHERE p.ticket_id = $1
     ORDER BY p.created_at`,
    [id]
  );
  res.json({ payments: rows });
};

export const addPayment: RequestHandler = async (req, res) => {
  const { id } = ticketIdParam.parse(req.params);
  const { amount, method } = addPaymentSchema.parse(req.body);

  const payment = await withTransaction(async (client) => {
    // Locking the ticket row means two payments at the same moment cannot both pass the check
    const ticket = await client.query(
      `SELECT t.ticket_no,
              t.status,
              ROUND((t.estimated_cost - COALESCE(
                (SELECT SUM(amount) FROM payments WHERE ticket_id = t.id), 0)) * 100)::int AS balance_cents
       FROM tickets t
       WHERE t.id = $1
       FOR UPDATE OF t`,
      [id]
    );
    if (!ticket.rows[0]) throw new AppError(404, "Ticket not found");
    if (ticket.rows[0].status === "cancelled") {
      throw new AppError(409, "Payments cannot be added to a cancelled ticket");
    }

    const cents = Math.round(amount * 100);
    if (cents > ticket.rows[0].balance_cents) {
      throw new AppError(
        409,
        `Payment is more than the remaining balance (${ticket.rows[0].balance_cents / 100})`
      );
    }

    const inserted = await client.query(
      `INSERT INTO payments (ticket_id, amount, method, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, amount::float8 AS amount, method, created_at AS "createdAt"`,
      [id, amount, method, req.user!.id]
    );
    await logAudit(
      req.user!.id,
      "payment",
      "ticket",
      id,
      { amount, method, ticketNo: ticket.rows[0].ticket_no },
      client
    );
    return inserted.rows[0];
  });

  res.status(201).json({ payment, ticket: await fetchTicket(id) });
};