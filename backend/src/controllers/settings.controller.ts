import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { logAudit } from "../utils/audit";
import { updateSettingsSchema } from "../validators/settings.validator";

const SETTINGS_SELECT = `
  SELECT shop_name AS "shopName",
         address,
         phone,
         receipt_footer AS "receiptFooter",
         low_stock_threshold AS "lowStockThreshold"
  FROM settings
  WHERE id = 1
`;

// Keys come from the zod schema, never from raw user input
const COLUMN_MAP = {
  shopName: "shop_name",
  address: "address",
  phone: "phone",
  receiptFooter: "receipt_footer",
  lowStockThreshold: "low_stock_threshold",
} as const;

export const getSettings: RequestHandler = async (_req, res) => {
  const { rows } = await pool.query(SETTINGS_SELECT);
  res.json({ settings: rows[0] });
};

export const updateSettings: RequestHandler = async (req, res) => {
  const data = updateSettingsSchema.parse(req.body);

  const entries = Object.entries(data).filter(([, v]) => v !== undefined) as [
    keyof typeof COLUMN_MAP,
    unknown,
  ][];
  const setClause = entries.map(([key], i) => `${COLUMN_MAP[key]} = $${i + 1}`).join(", ");

  await pool.query(`UPDATE settings SET ${setClause} WHERE id = 1`, entries.map(([, v]) => v));
  await logAudit(req.user!.id, "update", "settings", "1", { fields: entries.map(([key]) => key) });

  const { rows } = await pool.query(SETTINGS_SELECT);
  res.json({ settings: rows[0] });
};