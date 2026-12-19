import { z } from "zod";

export const payoutAccountSchema = z.object({
  bank: z.string().trim().min(3),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{6,20}$/),
  ownerName: z.string().trim().min(3),
});
