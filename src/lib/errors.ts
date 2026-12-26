import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

/**
 * Pesan aman untuk ditampilkan ke pengguna saat terjadi kegagalan
 * infrastruktur (database/Prisma). Detail teknis hanya boleh masuk log
 * server, tidak boleh bocor ke UI.
 */
export const INFRA_ERROR_MESSAGE =
  "Terjadi kendala pada server. Silakan coba lagi beberapa saat lagi.";

const PRISMA_LEAK_PATTERN =
  /prisma\.|Invalid `prisma|Transaction API error|Transaction already closed|Unique constraint failed|does not exist in the current database/i;

export function isPrismaError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError ||
    err instanceof Prisma.PrismaClientUnknownRequestError ||
    err instanceof Prisma.PrismaClientRustPanicError ||
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientValidationError
  );
}

/**
 * Mengubah error apa pun menjadi pesan yang layak tampil di UI:
 * - ZodError -> pesan validasi field (memang untuk pengguna)
 * - error Prisma / pesan internal -> INFRA_ERROR_MESSAGE
 * - error bisnis (dilempar service dengan pesan Indonesia) -> pesan aslinya
 * - selain itu -> `fallback`
 */
export function toUserMessage(err: unknown, fallback: string): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? fallback;
  }

  if (isPrismaError(err)) {
    return INFRA_ERROR_MESSAGE;
  }

  if (err instanceof Error) {
    const message = err.message.trim();
    if (!message || PRISMA_LEAK_PATTERN.test(message)) {
      return INFRA_ERROR_MESSAGE;
    }
    return message;
  }

  return fallback;
}
