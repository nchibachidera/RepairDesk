import { z } from "zod";

export const STATUSES = [
  "received",
  "diagnosing",
  "awaiting_parts",
  "repaired",
  "collected",
  "cancelled",
] as const;
export const PRIORITIES = ["normal", "urgent"] as const;

const uuid = z.string().uuid("Invalid id");

const ticketFields = z.object({
  deviceBrand: z.string().trim().min(2, "Brand is too short").max(50),
  deviceModel: z.string().trim().min(1, "Model is required").max(80),
  imei: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, "IMEI/serial must be 5 to 20 letters or digits")
    .nullish(),
  reportedFault: z.string().trim().min(3, "Describe the fault").max(500),
  accessoriesLeft: z.string().trim().max(250).nullish(),
  priority: z.enum(PRIORITIES),
  estimatedCost: z.number().min(0).max(100000000),
  technicianId: uuid.nullish(),
  notes: z.string().trim().max(1000).nullish(),
  expectedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
    .nullish(),
});

export const createTicketSchema = ticketFields
  .partial({ priority: true, estimatedCost: true })
  .extend({ customerId: uuid });

export const updateTicketSchema = ticketFields
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const updateStatusSchema = z.object({ status: z.enum(STATUSES) });

export const idParamSchema = z.object({ id: uuid });

export const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});