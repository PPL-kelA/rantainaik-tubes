import { z } from "zod";

export const whatIfItemSchema = z.object({
  condition: z.string().trim().min(3, "Kondisi minimal 3 karakter"),
  cause: z.string().trim().min(3, "Penyebab minimal 3 karakter"),
  steps: z
    .array(z.string().trim().min(1))
    .min(1, "Minimal 1 langkah penanganan"),
});

export const saveHelpEntrySchema = z.object({
  id: z.string().optional(),
  ruleCode: z
    .string()
    .trim()
    .min(2, "Kode aturan wajib diisi")
    .max(30, "Kode aturan maksimal 30 karakter"),
  title: z
    .string()
    .trim()
    .min(5, "Judul minimal 5 karakter")
    .max(160, "Judul maksimal 160 karakter"),
  category: z.string().trim().min(2, "Kategori wajib diisi").max(60),
  roleScope: z.enum(["UMKM", "INDUSTRY", "BOTH"]),
  summary: z.string().trim().min(10, "Ringkasan minimal 10 karakter"),
  ruleDetail: z.string().trim().min(10, "Detail aturan minimal 10 karakter"),
  steps: z.array(z.string().trim().min(1)).min(1, "Minimal 1 langkah panduan"),
  expectedResult: z
    .string()
    .trim()
    .min(5, "Hasil yang diharapkan wajib diisi"),
  whatIfs: z.array(whatIfItemSchema).default([]),
  relatedCodes: z.array(z.string().trim().min(1)).default([]),
  routeHref: z.string().trim().optional().or(z.literal("")),
  sortOrder: z.number().int().min(0).default(100),
});

export const submitBugReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Judul kendala minimal 5 karakter")
    .max(150, "Judul kendala maksimal 150 karakter"),
  feature: z.string().trim().min(2, "Nama fitur / menu wajib diisi").max(100),
  pageUrl: z.string().trim().max(300).optional().or(z.literal("")),
  relatedRuleCode: z.string().trim().max(40).optional().or(z.literal("")),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  stepsToReproduce: z
    .string()
    .trim()
    .min(10, "Ceritakan langkah yang dilakukan (minimal 10 karakter)"),
  expectedBehavior: z
    .string()
    .trim()
    .min(5, "Jelaskan hasil yang diharapkan"),
  actualBehavior: z
    .string()
    .trim()
    .min(5, "Jelaskan hasil aktual / bug yang terjadi"),
});

export const updateBugReportSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
  adminNote: z.string().trim().max(2000).optional().or(z.literal("")),
});
