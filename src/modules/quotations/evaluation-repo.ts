import { db } from "@/lib/db";

export async function listIndustryEvaluationQuotations(
  industryOrgId: string,
  rfqId?: string
) {
  return db.quotation.findMany({
    where: {
      ...(rfqId ? { rfqId } : {}),
      rfq: { industryOrgId },
      status: { notIn: ["DRAFT", "WITHDRAWN"] },
    },
    include: {
      rfq: {
        include: { lots: true, requirements: true, industryOrg: true },
      },
      umkmOrg: {
        include: {
          readinessSnapshots: { orderBy: { calculatedAt: "desc" }, take: 1 },
        },
      },
      lots: true,
      items: true,
      extraCosts: true,
      compliances: true,
      shortlists: true,
      sampleRequests: true,
      orders: {
        select: { id: true, orderNumber: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getIndustryRfqForEvaluation(
  rfqId: string,
  industryOrgId: string
) {
  return db.rfq.findFirst({
    where: { id: rfqId, industryOrgId },
    include: {
      lots: true,
      requirements: true,
      industryOrg: true,
    },
  });
}

export async function addQuotationShortlist(input: {
  rfqId: string;
  rfqLotId: string | null;
  quotationId: string;
  umkmOrgId: string;
}) {
  return db.quotationShortlist.create({ data: input });
}

export async function removeQuotationShortlist(input: {
  rfqId: string;
  rfqLotId: string | null;
  quotationId: string;
}) {
  return db.quotationShortlist.deleteMany({
    where: {
      rfqId: input.rfqId,
      rfqLotId: input.rfqLotId,
      quotationId: input.quotationId,
    },
  });
}

export async function countLotWinners(rfqLotId: string, umkmOrgId: string) {
  return db.quotationLot.count({
    where: {
      rfqLotId,
      status: "WON",
      quotation: { umkmOrgId },
    },
  });
}

export async function countUmkmWonLotsInRfq(rfqId: string, umkmOrgId: string) {
  return db.quotationLot.count({
    where: {
      status: "WON",
      quotation: { rfqId, umkmOrgId },
    },
  });
}

export async function countRfqWonQuotations(rfqId: string) {
  return db.quotation.count({
    where: { rfqId, status: "ACCEPTED" },
  });
}

export async function requestQuotationRevision(input: {
  quotationId: string;
  revisionNote: string;
  revisionDueAt: Date;
}) {
  return db.quotation.update({
    where: { id: input.quotationId },
    data: {
      status: "REVISION_REQUESTED",
      requestedTerms: {
        revisionNote: input.revisionNote,
        revisionRequestedAt: new Date().toISOString(),
        revisionDueAt: input.revisionDueAt.toISOString(),
      },
    },
  });
}

export async function rejectQuotationRecord(quotationId: string) {
  return db.quotation.update({
    where: { id: quotationId },
    data: { status: "REJECTED" },
  });
}

export async function findExistingSampleRequest(input: {
  quotationId: string;
  rfqLotId: string | null;
}) {
  return db.sampleRequest.findFirst({
    where: {
      quotationId: input.quotationId,
      rfqLotId: input.rfqLotId,
      status: { not: "CANCELLED" },
    },
  });
}

export async function countUnawardedLots(rfqId: string) {
  return db.rfqLot.count({
    where: { rfqId, status: { not: "WON" } },
  });
}

export async function listIndustrySampleRequests(industryOrgId: string) {
  return db.sampleRequest.findMany({
    where: { rfq: { industryOrgId } },
    include: {
      rfq: { select: { rfqNumber: true, title: true, needSample: true } },
      rfqLot: { select: { id: true, name: true, qtyTotal: true } },
      quotation: {
        include: { umkmOrg: { select: { id: true, name: true, city: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listUmkmSampleRequests(umkmOrgId: string) {
  return db.sampleRequest.findMany({
    where: { umkmOrgId },
    include: {
      rfq: { select: { rfqNumber: true, title: true } },
      rfqLot: { select: { id: true, name: true, qtyTotal: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getSampleRequest(sampleRequestId: string) {
  return db.sampleRequest.findUnique({ where: { id: sampleRequestId } });
}

export async function setQuotationWinner(rfqId: string, quotationId: string) {
  return db.$transaction(async (tx) => {
    await tx.quotation.updateMany({
      where: {
        rfqId,
        id: { not: quotationId },
        status: {
          in: [
            "SUBMITTED",
            "RESUBMITTED",
            "SHORTLISTED",
            "NEEDS_CONFIRMATION",
            "REVISION_REQUESTED",
          ],
        },
      },
      data: { status: "REJECTED" },
    });
    await tx.quotation.update({
      where: { id: quotationId },
      data: { status: "ACCEPTED" },
    });
    await tx.rfq.update({
      where: { id: rfqId },
      data: { status: "AWARDED" },
    });
  });
}

export async function setLotAward(input: {
  rfqId: string;
  rfqLotId: string;
  quotationId: string;
  status: "WON" | "BACKUP" | "REJECTED";
}) {
  return db.$transaction(async (tx) => {
    if (input.status === "WON") {
      await tx.quotationLot.updateMany({
        where: { rfqLotId: input.rfqLotId, status: "WON" },
        data: { status: "REJECTED" },
      });
    }
    await tx.quotationLot.updateMany({
      where: { rfqLotId: input.rfqLotId, quotationId: input.quotationId },
      data: { status: input.status },
    });
    await tx.rfqLot.update({
      where: { id: input.rfqLotId },
      data: { status: input.status === "WON" ? "WON" : "OPEN" },
    });

    if (input.status === "WON") {
      // Spec 7.4.6: Penawaran berstatus ACCEPTED bila minimal satu lotnya menang
      await tx.quotation.update({
        where: { id: input.quotationId },
        data: { status: "ACCEPTED" },
      });
    }

    const remaining = await tx.rfqLot.count({
      where: { rfqId: input.rfqId, status: { not: "WON" } },
    });
    await tx.rfq.update({
      where: { id: input.rfqId },
      data: { status: remaining === 0 ? "AWARDED" : "AWARDED_PARTIAL" },
    });
  });
}

export async function createSampleRequest(input: {
  rfqId: string;
  rfqLotId: string | null;
  quotationId: string;
  umkmOrgId: string;
  deadline: Date | null;
}) {
  return db.sampleRequest.create({ data: input });
}

export async function submitSample(input: {
  sampleRequestId: string;
  trackingNumber: string;
  documentationUrl?: string;
  notes?: string;
}) {
  return db.sampleRequest.update({
    where: { id: input.sampleRequestId },
    data: {
      status: "SUBMITTED",
      trackingNumber: input.trackingNumber,
      documentationUrl: input.documentationUrl,
      notes: input.notes,
      submittedAt: new Date(),
    },
  });
}

export async function decideSample(input: {
  sampleRequestId: string;
  decision: "APPROVED" | "REJECTED";
  decisionNote: string;
  materialScore: number;
  workmanshipScore: number;
  sizeScore: number;
  finishingScore: number;
}) {
  return db.sampleRequest.update({
    where: { id: input.sampleRequestId },
    data: {
      status: input.decision,
      decision: input.decision,
      decisionNote: input.decisionNote,
      materialScore: input.materialScore,
      workmanshipScore: input.workmanshipScore,
      sizeScore: input.sizeScore,
      finishingScore: input.finishingScore,
      decidedAt: new Date(),
    },
  });
}
