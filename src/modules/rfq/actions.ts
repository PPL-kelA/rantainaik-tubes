"use server";

import { auth } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import * as service from "./service";
import {
  createOrUpdateRfqSchema,
  createQuestionSchema,
  inviteUmkmSchema,
  answerQuestionSchema,
  createAddendumSchema,
  cancelRfqSchema,
} from "./schema";

export async function createDraftRfqAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false,
        error: "Sesi tidak valid, silakan masuk kembali",
      };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat membuat RFQ",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const parsed = createOrUpdateRfqSchema.parse(rawInput);
    const rfq = await service.createDraftRfq(parsed, orgId, session.user.id);

    revalidatePath("/industri");
    revalidatePath("/industri/rfq");

    return { success: true, rfqId: rfq.id, rfqNumber: rfq.rfqNumber };
  } catch (err: unknown) {
    console.error("[rfq] gagal membuat draft RFQ:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal membuat draft RFQ"),
    };
  }
}

export async function publishRfqAction(rfqId: string) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat menerbitkan RFQ",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const updated = await service.publishRfq(rfqId, orgId, session.user.id);

    revalidatePath("/industri");
    revalidatePath(`/industri/rfq/${rfqId}`);
    revalidatePath(`/umkm/rfq/${rfqId}`);
    revalidatePath("/umkm");

    return { success: true, rfqNumber: updated.rfqNumber };
  } catch (err: unknown) {
    console.error("[rfq] gagal menerbitkan RFQ:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal menerbitkan RFQ"),
    };
  }
}

export async function cancelRfqAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat membatalkan RFQ",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const parsed = cancelRfqSchema.parse(rawInput);
    const updated = await service.cancelRfq(parsed, orgId, session.user.id);

    revalidatePath("/industri");
    revalidatePath(`/industri/rfq/${parsed.rfqId}`);
    revalidatePath(`/umkm/rfq/${parsed.rfqId}`);

    return { success: true, rfqNumber: updated.rfqNumber };
  } catch (err: unknown) {
    console.error("[rfq] gagal membatalkan RFQ:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal membatalkan RFQ"),
    };
  }
}

export async function askQuestionAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "UMKM") {
      return {
        success: false,
        error: "Hanya akun UMKM yang dapat mengajukan pertanyaan",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi UMKM tidak ditemukan" };
    }

    const parsed = createQuestionSchema.parse(rawInput);
    const question = await service.askQuestion(parsed, orgId, session.user.id);

    revalidatePath(`/umkm/rfq/${parsed.rfqId}`);
    revalidatePath(`/industri/rfq/${parsed.rfqId}`);

    return { success: true, questionId: question.id };
  } catch (err: unknown) {
    console.error("[rfq] gagal mengajukan pertanyaan:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal mengajukan pertanyaan"),
    };
  }
}

export async function answerQuestionAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat menjawab pertanyaan",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const parsed = answerQuestionSchema.parse(rawInput);
    const updated = await service.answerQuestion(
      parsed,
      orgId,
      session.user.id
    );

    revalidatePath(`/industri/rfq/${updated.rfqId}`);
    revalidatePath(`/umkm/rfq/${updated.rfqId}`);

    return { success: true };
  } catch (err: unknown) {
    console.error("[rfq] gagal menjawab pertanyaan:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal menjawab pertanyaan"),
    };
  }
}

export async function inviteUmkmAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false,
        error: "Sesi tidak valid, silakan masuk kembali",
      };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat mengundang UMKM",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const parsed = inviteUmkmSchema.parse(rawInput);
    const invitation = await service.inviteUmkm(parsed, orgId, session.user.id);

    revalidatePath(`/industri/rfq/${parsed.rfqId}`);
    revalidatePath("/industri/mitra");

    return { success: true, invitationId: invitation.id };
  } catch (err: unknown) {
    console.error("[rfq] gagal mengundang UMKM:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal mengirim undangan"),
    };
  }
}

export async function createAddendumAction(rawInput: unknown) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Sesi tidak valid" };
    }

    if (session.user.role !== "INDUSTRY") {
      return {
        success: false,
        error: "Hanya akun Industri yang dapat menerbitkan addendum",
      };
    }

    const orgId = session.user.organizationId;
    if (!orgId) {
      return { success: false, error: "Organisasi industri tidak ditemukan" };
    }

    const parsed = createAddendumSchema.parse(rawInput);
    const addendum = await service.createAddendum(
      parsed,
      orgId,
      session.user.id
    );

    revalidatePath(`/industri/rfq/${parsed.rfqId}`);
    revalidatePath(`/umkm/rfq/${parsed.rfqId}`);
    revalidatePath("/umkm/penawaran");
    revalidatePath("/industri/penawaran");

    return { success: true, addendumNumber: addendum.addendumNumber };
  } catch (err: unknown) {
    console.error("[rfq] gagal menerbitkan addendum:", err);
    return {
      success: false,
      error: toUserMessage(err, "Gagal menerbitkan addendum"),
    };
  }
}
