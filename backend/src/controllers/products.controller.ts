import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { withTransaction } from "../db/transaction";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import {
  createProductSchema,
  updateProductSchema,
  restockSchema,
  adjustSchema,
  idParamSchema,
  listQuerySchema,
  movementsQuerySchema,
} from "../validators/products.validator";

const PRODUCT_SELECT = `
  SELECT
    id, sku, name, category, type,
    cost_price::float8 AS "costPrice",
    selling_price::float8 AS "sellingPrice",
    stock_qty AS "stockQty",
    reorder_level AS "reorderLevel",
    (stock_qty <= reorder_level) AS "lowStock",
    image_url AS "imageUrl",
    active
  FROM products
`;

// Staff must not see what the shop paid for an item
function present(row: Record<string, unknown>, role: string | undefined) {
  if (role === "owner") return row;
  const { costPrice, ...safe } = row;
  return safe;
}

// Keys come from the zod schema, never from raw user input
const COLUMN_MAP = {
  sku: "sku",
  name: "name",
  category: "category",
  type: "type",
  costPrice: "cost_price",
  sellingPrice: "selling_price",
  reorderLevel: "reorder_level",
  imageUrl: "image_url",
  active: "active",
} as const;

export const listProducts: RequestHandler = async (req, res) => {
  const { search, category, type, lowStock, includeInactive, limit, offset } =
    listQuerySchema.parse(req.query);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (!(includeInactive === "true" && req.user!.role === "owner")) {
    conditions.push("active = TRUE");
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(name ILIKE $${params.length} OR sku ILIKE $${params.length})`);
  }
  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }
  if (type) {
    params.push(type);
    conditions.push(`type = $${params.length}`);
  }
  if (lowStock === "true") conditions.push("stock_qty <= reorder_level");

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit, offset);

  const { rows } = await pool.query(
    `${PRODUCT_SELECT} ${where} ORDER BY name ASC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ products: rows.map((r) => present(r, req.user!.role)) });
};

export const getProduct: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { rows } = await pool.query(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
  if (!rows[0]) throw new AppError(404, "Product not found");
  res.json({ product: present(rows[0], req.user!.role) });
};

export const createProduct: RequestHandler = async (req, res) => {
  const data = createProductSchema.parse(req.body);

  const product = await withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO products
         (sku, name, category, type, cost_price, selling_price, stock_qty, reorder_level, image_url, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        data.sku,
        data.name,
        data.category,
        data.type,
        data.costPrice,
        data.sellingPrice,
        data.initialStock,
        data.reorderLevel ?? 5,
        data.imageUrl ?? null,
        data.active ?? true,
      ]
    );
    const id = inserted.rows[0].id;

    if (data.initialStock > 0) {
      await client.query(
        `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
         VALUES ($1, 'restock', $2, 'Opening stock', $3)`,
        [id, data.initialStock, req.user!.id]
      );
    }
    await logAudit(req.user!.id, "create", "product", id, { sku: data.sku, name: data.name }, client);

    const { rows } = await client.query(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
    return rows[0];
  });

  res.status(201).json({ product });
};

export const updateProduct: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const data = updateProductSchema.parse(req.body);

  const product = await withTransaction(async (client) => {
    const before = await client.query(
      `SELECT cost_price::float8 AS "costPrice", selling_price::float8 AS "sellingPrice"
       FROM products WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!before.rows[0]) throw new AppError(404, "Product not found");

    const entries = Object.entries(data).filter(([, v]) => v !== undefined) as [
      keyof typeof COLUMN_MAP,
      unknown,
    ][];
    const setClause = entries.map(([key], i) => `${COLUMN_MAP[key]} = $${i + 1}`).join(", ");
    await client.query(`UPDATE products SET ${setClause} WHERE id = $${entries.length + 1}`, [
      ...entries.map(([, v]) => v),
      id,
    ]);

    const details: Record<string, unknown> = { fields: entries.map(([key]) => key) };
    if (data.costPrice !== undefined) {
      details.costPrice = { from: before.rows[0].costPrice, to: data.costPrice };
    }
    if (data.sellingPrice !== undefined) {
      details.sellingPrice = { from: before.rows[0].sellingPrice, to: data.sellingPrice };
    }
    await logAudit(req.user!.id, "update", "product", id, details, client);

    const { rows } = await client.query(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
    return rows[0];
  });

  res.json({ product });
};

export const restockProduct: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { quantity, reference } = restockSchema.parse(req.body);

  const product = await withTransaction(async (client) => {
    const updated = await client.query(
      `UPDATE products SET stock_qty = stock_qty + $1
       WHERE id = $2 AND active = TRUE RETURNING id`,
      [quantity, id]
    );
    if (!updated.rows[0]) throw new AppError(404, "Product not found or inactive");

    await client.query(
      `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
       VALUES ($1, 'restock', $2, $3, $4)`,
      [id, quantity, reference ?? null, req.user!.id]
    );
    await logAudit(req.user!.id, "restock", "product", id, { quantity, reference }, client);

    const { rows } = await client.query(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
    return rows[0];
  });

  res.json({ product: present(product, req.user!.role) });
};

export const adjustStock: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { quantity, reason } = adjustSchema.parse(req.body);

  const product = await withTransaction(async (client) => {
    // The condition stops stock from ever going below zero
    const updated = await client.query(
      `UPDATE products SET stock_qty = stock_qty + $1
       WHERE id = $2 AND stock_qty + $1 >= 0 RETURNING id`,
      [quantity, id]
    );
    if (!updated.rows[0]) {
      const exists = await client.query("SELECT 1 FROM products WHERE id = $1", [id]);
      if (!exists.rows[0]) throw new AppError(404, "Product not found");
      throw new AppError(409, "Not enough stock for this adjustment");
    }

    await client.query(
      `INSERT INTO stock_movements (product_id, type, quantity, reference, user_id)
       VALUES ($1, 'adjustment', $2, $3, $4)`,
      [id, quantity, reason, req.user!.id]
    );
    await logAudit(req.user!.id, "stock_adjustment", "product", id, { quantity, reason }, client);

    const { rows } = await client.query(`${PRODUCT_SELECT} WHERE id = $1`, [id]);
    return rows[0];
  });

  res.json({ product });
};

export const listMovements: RequestHandler = async (req, res) => {
  const { productId, type, limit, offset } = movementsQuerySchema.parse(req.query);

  const conditions: string[] = [];
  const params: unknown[] = [];
  if (productId) {
    params.push(productId);
    conditions.push(`m.product_id = $${params.length}`);
  }
  if (type) {
    params.push(type);
    conditions.push(`m.type = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit, offset);

  const { rows } = await pool.query(
    `SELECT
       m.id,
       m.product_id AS "productId",
       p.name AS "productName",
       m.type,
       m.quantity,
       m.reference,
       u.name AS "userName",
       m.created_at AS "createdAt"
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.user_id
     ${where}
     ORDER BY m.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  res.json({ movements: rows });
};