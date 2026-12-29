import { describe, it, expect } from "vitest";
import { saveHelpEntrySchema, submitBugReportSchema } from "./schema";
import { DEFAULT_HELP_ENTRIES } from "./default-entries";

describe("Help & Bug Report schemas", () => {
  it("seluruh default help entries valid terhadap skema", () => {
    for (const entry of DEFAULT_HELP_ENTRIES) {
      const parsed = saveHelpEntrySchema.safeParse(entry);
      expect(parsed.success, `Entry ${entry.ruleCode} harus valid`).toBe(true);
    }
  });

  it("menolak laporan bug dengan deskripsi langkah terlalu singkat", () => {
    const res = submitBugReportSchema.safeParse({
      title: "Bug tombol error",
      feature: "Penawaran",
      severity: "HIGH",
      stepsToReproduce: "klik",
      expectedBehavior: "Harusnya terkirim",
      actualBehavior: "Muncul error",
    });
    expect(res.success).toBe(false);
  });

  it("menerima laporan bug yang lengkap", () => {
    const res = submitBugReportSchema.safeParse({
      title: "Muncul error 7.4.3 padahal semua field terisi",
      feature: "Form Penawaran (/umkm/rfq/[id]/penawaran)",
      relatedRuleCode: "7.4.3",
      severity: "MEDIUM",
      stepsToReproduce:
        "Buka RFQ-0007, isi semua harga dan matriks wajib, klik Kirim Penawaran",
      expectedBehavior: "Muncul pop-up sukses dan status menjadi SUBMITTED",
      actualBehavior: "Muncul pop-up error 7.4.3",
    });
    expect(res.success).toBe(true);
  });
});
