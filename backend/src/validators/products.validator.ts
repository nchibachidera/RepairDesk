import { z } from "zod";

const uuid = z.string().uuid("Invalid id");
const money = z.number().min(0, "Cannot be negative").max(100000000);

const productFields = z.object({
  sku: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9\-_.]+$/, "SKU can only contain letters, digits, - _ and ."),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  type: z.enum(["accessory", "spare_part"]),
  costPrice: money,
  sellingPrice: money,
  reorderLevel: z.number().int().min(0).max(100000),
  imageUrl: z.string().trim().url("Must be a valid URL").max(500).nullish(),
  active: z.boolean(),
});

export const createProductSchema = productFields
  .partial({ reorderLevel: true, active: true })
  .extend({ initialStock: z.number().int().min(0).max(1000000).default(0) });

export const updateProductSchema = productFields
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const restockSchema = z.object({
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(100000),
  reference: z.string().trim().max(120).nullish(),
});

export const adjustSchema = z.object({
  quantity: z
    .number()
    .int()
    .refine((n) => n !== 0, "Quantity cannot be 0")
    .refine((n) => Math.abs(n) <= 100000, "Quantity is too large"),
  reason: z.string().trim().min(3, "Give a reason for the adjustment").max(200),
});

export const idParamSchema = z.object({ id: uuid });

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  type: z.enum(["accessory", "spare_part"]).optional(),
  lowStock: z.enum(["true", "false"]).optional(),
  includeInactive: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

export const movementsQuerySchema = z.object({
  productId: uuid.optional(),
  type: z.enum(["restock", "sale", "repair_use", "adjustment"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});