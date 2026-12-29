"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { requireRole } from "@/modules/auth/rules";
import { audit } from "@/modules/audit/service";
import {
  saveHelpEntrySchema,
  submitBugReportSchema,
  updateBugReportSchema,
} from "./schema";
import {
  createBugReportInDb,
  deleteHelpEntryInDb,
  saveHelpEntryInDb,
  updateBugReportInDb,
} from "./repo";

function revalidateHelpPaths() {
  revalidatePath("/umkm/bantuan");
  revalidatePath("/industri/bantuan");
  revalidatePath("/admin/bantuan");
}

export async function saveHelpEntryAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["ADMIN"]);

    const parsed = saveHelpEntrySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false as const,
        error: parsed.error.issues[0]?.message ?? "Data panduan tidak valid.",
      };
    }

    const entry = await saveHelpEntryInDb(parsed.data, session.user.id);
    await audit({
      entity: "HELP_ENTRY",
      entityId: entry.id,
      action: parsed.data.id ? "HELP_ENTRY_UPDATED" : "HELP_ENTRY_CREATED",
      actorId: session.user.id,
      details: { ruleCode: entry.ruleCode, title: entry.title },
    });

    revalidateHelpPaths();
    return { success: true as const, entry };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menyimpan panduan / aturan FAQ."),
    };
  }
}

export async function deleteHelpEntryAction(id: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["ADMIN"]);

    await deleteHelpEntryInDb(id);
    await audit({
      entity: "HELP_ENTRY",
      entityId: id,
      action: "HELP_ENTRY_DELETED",
      actorId: session.user.id,
    });

    revalidateHelpPaths();
    return { success: true as const };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal menghapus panduan FAQ."),
    };
  }
}

export async function submitBugReportAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.user.email) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }

    const parsed = submitBugReportSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false as const,
        error:
          parsed.error.issues[0]?.message ?? "Data laporan bug tidak valid.",
      };
    }

    const report = await createBugReportInDb({
      reporterUserId: session.user.id,
      reporterOrgId: session.user.organizationId ?? null,
      reporterRole: session.user.role as "UMKM" | "INDUSTRY" | "ADMIN",
      reporterEmail: session.user.email,
      ...parsed.data,
    });

    await audit({
      entity: "BUG_REPORT",
      entityId: report.id,
      action: "BUG_REPORT_SUBMITTED",
      actorId: session.user.id,
      details: {
        ticketNumber: report.ticketNumber,
        severity: report.severity,
        feature: report.feature,
        relatedRuleCode: report.relatedRuleCode,
      },
    });

    revalidateHelpPaths();
    return { success: true as const, report };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal mengirim tiket laporan bug."),
    };
  }
}

export async function updateBugReportAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false as const,
        error: "Silakan masuk terlebih dahulu.",
      };
    }
    requireRole(session.user.role, ["ADMIN"]);

    const parsed = updateBugReportSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false as const,
        error:
          parsed.error.issues[0]?.message ?? "Pembaruan tiket tidak valid.",
      };
    }

    const report = await updateBugReportInDb(parsed.data);
    await audit({
      entity: "BUG_REPORT",
      entityId: report.id,
      action: "BUG_REPORT_UPDATED",
      actorId: session.user.id,
      details: {
        ticketNumber: report.ticketNumber,
        status: report.status,
      },
    });

    revalidateHelpPaths();
    return { success: true as const, report };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: toUserMessage(err, "Gagal memperbarui status tiket bug."),
    };
  }
}
