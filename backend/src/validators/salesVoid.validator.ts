import { z } from "zod";

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason for voiding this sale").max(200),
});