import { z } from "zod";

const phone = z
  .string()
  .trim()
  .min(7, "Phone number is too short")
  .max(20, "Phone number is too long")
  .regex(/^[0-9+()\-\s]+$/, "Phone can only contain digits, spaces, +, - and brackets");

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  phone,
  email: z.string().trim().email("Invalid email").max(120).nullish(),
  address: z.string().trim().max(250).nullish(),
});

export const updateCustomerSchema = createCustomerSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const idParamSchema = z.object({ id: z.string().uuid("Invalid id") });

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});