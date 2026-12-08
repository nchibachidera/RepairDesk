import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { withTransaction } from "../db/transaction";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import { createSaleSchema, idParamSchema, listQuerySchema } from "../validators/sales.validator";

const STAFF_MAX_DISCOUNT_PERCENT = 10;

async function fetchSale(id: string) {
  const sale = await pool.query(
    `SELECT s.id,
            s.receipt_no AS "receiptNo",
            s.customer_id AS "customerId",
            c.name AS "customerName",
            s.subtotal::float8 AS subtotal,
            s.discount::float8 AS discount,
            s.total::float8 AS total,
            s.payment_method AS "paymentMethod",
            s.cashier_id AS "cashierId",
            u.name AS "cashierName",
            s.created_at AS "createdAt"
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     JOIN users u ON u.id = s.cashier_id
     WHERE s.id = $1`,
    [id]
  );
  if (!sale.rows[0]) throw new AppError(404, "Sale not found");

  const items = await pool.query(
    `SELECT product_id AS "productId",
            name,
            quantity,
            unit_price::float8 AS "unitPrice",
            (quantity * unit_price)::float8 AS "lineTotal"
     FROM sale_items
     WHERE sale_id = $1
     ORDER BY name`,
    [id]
  );
  return { ...sale.rows[0], items: items.rows };
}

export const createSale: RequestHandler = async (req, res) => {
  const data = createSaleSchema.parse(req.body);
  const user = req.user!;

  const saleId = await withTransaction(async (client) => {
    if (data.customerId) {
      const customer = await client.query("SELECT 1 FROM customers WHERE id = $1", [data.customerId]);
      if (!customer.rows[0]) throw new AppError(400, "Customer does not exist");
    }

    // Merge repeated products, then process in a fixed order so concurrent sales cannot deadlock
    const merged = new Map<string, number>();
    for (const item of data.items) {
      merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
    }
    const ordered = [...merged.entries()].sort(([a], [b]) => a.localeCompare(b));

    const lines: { productId: string; quantity: number; name: string; unitCents: number }[] = [];
    let subtotalCents = 0;

    for (const [productId, quantity] of ordered) {
      // Price comes from the database. The WHERE clause stops stock from going below zero.
      const updated = await client.query(
        `UPDATE products SET stock_qty = stock_qty - $1
         WHERE id = $2 AND active = TRUE AND stock_qty >= $1
         RETURNING name, ROUND(selling_price * 100)::int AS price_cents`,
        [quantity, productId]
      );
      if (!updated.rows[0]) {
        const product = await client.query(
          "SELECT name, active, stock_qty FROM products WHERE id = $1",
          [productId]
        );
        if (!product.rows[0] || !product.rows[0].active) {
          throw new AppError(404, "A product in the cart was not found or is inactive");
        }
        throw new AppError(
          409,
          `Not enough stock for ${product.rows[0].name} (${product.rows[0].stock_qty} available)`
        );
      }
      const unitCents: number = updated.rows[0].price_cents;
      lines.push({ productId, quantity, name: updated.rows[0].name, unitCents });
      subtotalCents += unitCents * quantity;
    }

    const discountCents = Math.round(data.discount * 100);
    if (discountCents > subtotalCents) {
      throw new AppError(400, "Discount cannot be more than the subtotal");
    }
    if (user.role === "staff" && discountCents * 100 > subtotalCents * STAFF_MAX_DISCOUNT_PERCENT) {
      throw new AppError(403, `Staff can give a discount of at most ${STAFF_MAX_DISCOUNT_PERCENT}%`);
    }
    const totalCents = subtotalCents - discountCents;

    const inserted = await client.query(
      `INSERT INTO sales (customer_id, subtotal, discount, total, payment_method, cashier_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, receipt_no`,
      [
        data.customerId ?? null,
        subtotalCents / 100,
        discountCents / 100,
        totalCents / 100,
        data.paymentMethod,
        user.id,
      ]
    );
    const { id, receipt_no: receiptNo } = inserted.rows[0];

    for (const line of lines) {
      await client.query(
        `INSERT INTO sale_items (sale_id, product_id, name, quantity, unit_price)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, line.productId, line.name, line.quantity, line.unitCents / 100]
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
         VALUES ($1, 'sale', $2, $3, $4)`,
        [line.productId, -line.quantity, receiptNo, user.id]
      );
    }

    await logAudit(
      user.id,
      "sale",
      "sale",
      id,
      { receiptNo, total: totalCents / 100, discount: discountCents / 100, paymentMethod: data.paymentMethod },
      client
    );
    return id as string;
  });

  res.status(201).json({ sale: await fetchSale(saleId) });
};

export const getSale: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  res.json({ sale: await fetchSale(id) });
};

export const listSales: RequestHandler = async (req, res) => {
  const { from, to, paymentMethod, cashierId, search, limit, offset } = listQuerySchema.parse(req.query);
  const user = req.user!;

  const conditions: string[] = [];
  const params: unknown[] = [];

  // Staff only ever see their own sales; the owner can see everyone's or filter by cashier
  if (user.role === "staff") {
    params.push(user.id);
    conditions.push(`s.cashier_id = $${params.length}`);
  } else if (cashierId) {
    params.push(cashierId);
    conditions.push(`s.cashier_id = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`s.created_at >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`s.created_at < ($${params.length}::date + 1)`);
  }
  if (paymentMethod) {
    params.push(paymentMethod);
    conditions.push(`s.payment_method = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`s.receipt_no ILIKE $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit, offset);

  const { rows } = await pool.query(
    `SELECT s.id,
            s.receipt_no AS "receiptNo",
            c.name AS "customerName",
            (SELECT COALESCE(SUM(quantity), 0)::int FROM sale_items WHERE sale_id = s.id) AS "itemCount",
            s.subtotal::float8 AS subtotal,
            s.discount::float8 AS discount,
            s.total::float8 AS total,
            s.payment_method AS "paymentMethod",
            u.name AS "cashierName",
            s.created_at AS "createdAt"
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     JOIN users u ON u.id = s.cashier_id
     ${where}
     ORDER BY s.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ sales: rows });
};