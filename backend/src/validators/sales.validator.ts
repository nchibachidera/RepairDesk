import { z } from "zod";

const uuid = z.string().uuid("Invalid id");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");

export const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: uuid,
        quantity: z.number().int().min(1, "Quantity must be at least 1").max(1000),
      })
    )
    .min(1, "Add at least one item")
    .max(50, "Too many items in one sale"),
  discount: z
    .number()
    .min(0, "Discount cannot be negative")
    .max(100000000)
    .refine((n) => Math.round(n * 100) / 100 === n, "Use at most 2 decimal places")
    .default(0),
  paymentMethod: z.enum(["cash", "transfer", "pos"]),
  customerId: uuid.nullish(),
});

export const idParamSchema = z.object({ id: uuid });

export const listQuerySchema = z.object({
  from: date.optional(),
  to: date.optional(),
  paymentMethod: z.enum(["cash", "transfer", "pos"]).optional(),
  cashierId: uuid.optional(),
  search: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});