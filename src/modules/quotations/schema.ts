import { z } from "zod";

export const complianceAnswerSchema = z.enum([
  "SESUAI",
  "ALTERNATIF",
  "TIDAK_SESUAI",
]);

export const extraCostUnitSchema = z.enum(["SEKALI", "PER_PCS"]);

export const quotationItemInputSchema = z.object({
  rfqItemId: z.string().min(1, "ID item RFQ wajib diisi"),
  unitPrice: z.coerce
    .number()
    .int("Harga satuan harus berupa bilangan bulat rupiah")
    .min(0, "Harga satuan tidak boleh negatif"),
  quantity: z.coerce
    .number()
    .int("Kuantitas harus bilangan bulat")
    .min(1, "Kuantitas minimal 1 pcs"),
  offeredMaterial: z
    .string()
    .trim()
    .min(1, "Bahan yang ditawarkan wajib diisi"),
  materialStatus: z.enum(["SESUAI", "ALTERNATIF"]).default("SESUAI"),
  offeredDecoration: z.string().trim().optional().nullable(),
});

export const quotationExtraCostInputSchema = z.object({
  name: z.string().trim().min(1, "Nama biaya tambahan wajib diisi"),
  amount: z.coerce
    .number()
    .int("Nominal biaya tambahan harus bilangan bulat rupiah")
    .min(0, "Nominal biaya tidak boleh negatif"),
  unit: extraCostUnitSchema.default("SEKALI"),
});

export const quotationComplianceInputSchema = z.object({
  requirementId: z.string().min(1, "ID syarat wajib diisi"),
  answer: complianceAnswerSchema,
  notes: z.string().trim().optional().nullable(),
});

export const quotationLotInputSchema = z.object({
  rfqLotId: z.string().min(1, "ID lot wajib diisi"),
  unitPrice: z.coerce
    .number()
    .int("Harga satuan lot harus bilangan bulat rupiah")
    .min(1, "Harga satuan lot harus lebih dari Rp0"),
  leadTimeDays: z.coerce
    .number()
    .int("Lead time lot harus bilangan bulat")
    .min(1, "Lead time lot minimal 1 hari"),
  allocatedCapacity: z.coerce
    .number()
    .int("Kapasitas lot harus bilangan bulat")
    .min(0, "Kapasitas lot tidak boleh negatif"),
  materialSource: z.string().trim().min(1, "Sumber bahan lot wajib diisi"),
  willingEqualPrice: z.boolean().default(false),
  willingExtraLot: z.boolean().default(false),
});

export const saveQuotationSchema = z.object({
  quotationId: z.string().min(1).optional().nullable(),
  rfqId: z.string().min(1, "ID RFQ wajib diisi"),
  intent: z.enum(["DRAFT", "SUBMIT"]).default("SUBMIT"),
  validUntil: z.string().min(1, "Masa berlaku penawaran wajib diisi"),
  includePpn: z.boolean().default(false),
  leadTimeDays: z.coerce
    .number()
    .int("Lead time harus bilangan bulat")
    .min(1, "Lead time minimal 1 hari"),
  allocatedCapacity: z.coerce
    .number()
    .int("Kapasitas dialokasikan harus bilangan bulat")
    .min(0, "Kapasitas tidak boleh negatif"),
  fulfillableDate: z.string().min(1, "Tanggal sanggup kirim wajib diisi"),
  shippingBearer: z.string().trim().optional().nullable(),
  rejectPolicy: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  items: z.array(quotationItemInputSchema).default([]),
  extraCosts: z.array(quotationExtraCostInputSchema).default([]),
  compliances: z.array(quotationComplianceInputSchema).default([]),
  lots: z.array(quotationLotInputSchema).default([]),
});

export const withdrawQuotationSchema = z.object({
  quotationId: z.string().min(1, "ID penawaran wajib diisi"),
});

export const confirmQuotationAddendumSchema = z.object({
  quotationId: z.string().min(1, "ID penawaran wajib diisi"),
});

export type SaveQuotationInput = z.infer<typeof saveQuotationSchema>;
export type WithdrawQuotationInput = z.infer<typeof withdrawQuotationSchema>;
export type ConfirmQuotationAddendumInput = z.infer<
  typeof confirmQuotationAddendumSchema
>;
