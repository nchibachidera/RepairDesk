import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { AppError } from "../utils/appError";
import { logAudit } from "../utils/audit";
import {
  createCustomerSchema,
  updateCustomerSchema,
  idParamSchema,
  listQuerySchema,
} from "../validators/customers.validator";

const COLUMNS = `id, name, phone, email, address, created_at AS "createdAt"`;

export const listCustomers: RequestHandler = async (req, res) => {
  const { search } = listQuerySchema.parse(req.query);
  const { rows } = search
    ? await pool.query(
        `SELECT ${COLUMNS} FROM customers
         WHERE name ILIKE $1 OR phone ILIKE $1
         ORDER BY created_at DESC LIMIT 100`,
        [`%${search}%`]
      )
    : await pool.query(`SELECT ${COLUMNS} FROM customers ORDER BY created_at DESC LIMIT 100`);
  res.json({ customers: rows });
};

export const getCustomer: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM customers WHERE id = $1`, [id]);
  if (!rows[0]) throw new AppError(404, "Customer not found");
  res.json({ customer: rows[0] });
};

export const createCustomer: RequestHandler = async (req, res) => {
  const data = createCustomerSchema.parse(req.body);
  const { rows } = await pool.query(
    `INSERT INTO customers (name, phone, email, address)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS}`,
    [data.name, data.phone, data.email ?? null, data.address ?? null]
  );
  await logAudit(req.user!.id, "create", "customer", rows[0].id, { name: rows[0].name });
  res.status(201).json({ customer: rows[0] });
};

export const updateCustomer: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const data = updateCustomerSchema.parse(req.body);

  // Keys come from the zod schema (name, phone, email, address only), never from raw user input
  const entries = Object.entries(data).filter(([, value]) => value !== undefined);
  const setClause = entries.map(([key], i) => `${key} = $${i + 1}`).join(", ");
  const values = entries.map(([, value]) => value);

  const { rows } = await pool.query(
    `UPDATE customers SET ${setClause} WHERE id = $${entries.length + 1} RETURNING ${COLUMNS}`,
    [...values, id]
  );
  if (!rows[0]) throw new AppError(404, "Customer not found");

  await logAudit(req.user!.id, "update", "customer", id, { fields: entries.map(([key]) => key) });
  res.json({ customer: rows[0] });
};