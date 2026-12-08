import { z } from "zod";

const uuid = z.string().uuid("Invalid id");

export const ticketIdParam = z.object({ id: uuid });
export const partParams = z.object({ id: uuid, partId: uuid });

export const addPartSchema = z.object({
  productId: uuid,
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(1000),
});

export const addPaymentSchema = z.object({
  amount: z
    .number()
    .positive("Amount must be greater than 0")
    .max(100000000)
    .refine((n) => Math.round(n * 100) / 100 === n, "Use at most 2 decimal places"),
  method: z.enum(["cash", "transfer", "pos"]),
});