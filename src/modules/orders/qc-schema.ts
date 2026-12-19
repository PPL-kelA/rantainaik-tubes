import { z } from "zod";

export const qcInputSchema = z.object({
  result: z.enum(["PASSED", "PASSED_WITH_NOTES", "FAILED"]),
  acceptedBySize: z.record(z.string(), z.number().int().nonnegative()),
  rejectedBySize: z.record(z.string(), z.number().int().nonnegative()),
  defects: z.array(
    z.object({
      size: z.string().trim().min(1),
      type: z.enum([
        "SEWING",
        "SIZE",
        "FABRIC_STAIN",
        "DECORATION",
        "LABEL_PACKING",
        "LOT_VARIATION",
      ]),
      quantity: z.number().int().positive(),
    })
  ),
  evidenceUrls: z.array(z.string().trim().min(1)),
  note: z.string().trim().max(4000).optional(),
});

export const qcSubmissionSchema = qcInputSchema.omit({ evidenceUrls: true });
