import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Za-z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one digit");

const userFields = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  email: z.string().trim().toLowerCase().email("Invalid email").max(120),
  role: z.enum(["owner", "staff"]),
  active: z.boolean(),
});

export const createUserSchema = userFields
  .pick({ name: true, email: true, role: true })
  .extend({ password: passwordSchema });

export const updateUserSchema = userFields
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const resetPasswordSchema = z.object({ newPassword: passwordSchema });

export const idParamSchema = z.object({ id: z.string().uuid("Invalid id") });