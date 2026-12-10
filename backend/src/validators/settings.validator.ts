import { z } from "zod";

export const updateSettingsSchema = z
  .object({
    shopName: z.string().trim().min(2, "Shop name is too short").max(100),
    address: z.string().trim().max(250).nullable(),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[0-9+()\-\s]*$/, "Phone can only contain digits, spaces, +, - and brackets")
      .nullable(),
    receiptFooter: z.string().trim().max(200).nullable(),
    lowStockThreshold: z.number().int().min(0).max(100000),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");