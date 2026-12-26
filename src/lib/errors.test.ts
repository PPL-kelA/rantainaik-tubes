import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { INFRA_ERROR_MESSAGE, isPrismaError, toUserMessage } from "./errors";

describe("toUserMessage", () => {
  it("memakai pesan validasi Zod untuk input pengguna", () => {
    const schema = z.object({
      title: z.string().min(3, "Judul minimal 3 karakter"),
    });
    const result = schema.safeParse({ title: "ab" });
    expect(result.success).toBe(false);

    const message = toUserMessage(result.error, "Gagal menyimpan");
    expect(message).toBe("Judul minimal 3 karakter");
  });

  it("menyembunyikan pesan teknis Prisma di balik pesan umum", () => {
    const err = new Prisma.PrismaClientKnownRequestError(
      "Invalid `prisma.rfqLot.create()` invocation",
      { code: "P2028", clientVersion: "6.19.3" }
    );

    expect(isPrismaError(err)).toBe(true);
    expect(toUserMessage(err, "Gagal menerbitkan RFQ")).toBe(
      INFRA_ERROR_MESSAGE
    );
  });

  it("tidak membocorkan pesan transaksi mentah yang dilempar sebagai Error biasa", () => {
    const err = new Error(
      "Invalid `prisma.rfq.findUniqueOrThrow()` invocation: Transaction API error: " +
        "Transaction already closed: A query cannot be executed on an expired transaction."
    );

    expect(toUserMessage(err, "Gagal menerbitkan RFQ")).toBe(
      INFRA_ERROR_MESSAGE
    );
  });

  it("mempertahankan pesan bisnis dari service", () => {
    const err = new Error(
      "RFQ hanya dapat diterbitkan oleh organisasi pemiliknya"
    );
    expect(toUserMessage(err, "Gagal menerbitkan RFQ")).toBe(
      "RFQ hanya dapat diterbitkan oleh organisasi pemiliknya"
    );
  });

  it("memakai fallback untuk nilai non-Error", () => {
    expect(toUserMessage("boom", "Gagal menerbitkan RFQ")).toBe(
      "Gagal menerbitkan RFQ"
    );
  });
});
