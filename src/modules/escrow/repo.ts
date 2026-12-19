import { db } from "@/lib/db";

export async function getOrderEscrow(orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    include: {
      escrowAccount: {
        include: { funding: true, entries: { orderBy: { createdAt: "asc" } } },
      },
    },
  });
}

export async function fundEscrowInDb(input: {
  orderId: string;
  amount: bigint;
  deadlineAt: Date;
  actorId?: string | null;
}) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: { escrowAccount: { include: { funding: true } } },
    });
    if (!order?.escrowAccount)
      throw new Error("Escrow account tidak ditemukan");
    const funding = order.escrowAccount.funding[0];
    if (funding?.status === "FUNDED") return order.escrowAccount;
    if (new Date() > input.deadlineAt) {
      await tx.order.update({
        where: { id: input.orderId },
        data: { status: "CANCELLED", escrowStatus: "EXPIRED" },
      });
      await tx.funding.upsert({
        where: { escrowAccountId: order.escrowAccount.id },
        create: {
          escrowAccountId: order.escrowAccount.id,
          amount: input.amount,
          status: "EXPIRED",
          deadlineAt: input.deadlineAt,
        },
        update: { status: "EXPIRED" },
      });
      throw new Error("Batas waktu pendanaan telah lewat");
    }

    await tx.escrowLedgerEntry.createMany({
      data: [
        {
          escrowAccountId: order.escrowAccount.id,
          type: "FUND_IN",
          amount: input.amount,
          balanceBefore: BigInt(0),
          balanceAfter: input.amount,
          idempotencyKey: `fund:${input.orderId}`,
          createdBy: input.actorId ?? null,
        },
        {
          escrowAccountId: order.escrowAccount.id,
          type: "HOLD",
          amount: input.amount,
          balanceBefore: input.amount,
          balanceAfter: input.amount,
          idempotencyKey: `hold:${input.orderId}`,
          createdBy: input.actorId ?? null,
        },
      ],
      skipDuplicates: true,
    });
    await tx.escrowAccount.update({
      where: { id: order.escrowAccount.id },
      data: { balance: input.amount },
    });
    await tx.funding.upsert({
      where: { escrowAccountId: order.escrowAccount.id },
      create: {
        escrowAccountId: order.escrowAccount.id,
        amount: input.amount,
        status: "FUNDED",
        deadlineAt: input.deadlineAt,
        fundedAt: new Date(),
      },
      update: {
        status: "FUNDED",
        amount: input.amount,
        deadlineAt: input.deadlineAt,
        fundedAt: new Date(),
      },
    });
    await tx.order.update({
      where: { id: input.orderId },
      data: { status: "CONFIRMED", escrowStatus: "FUNDED" },
    });
    return tx.escrowAccount.findUnique({
      where: { id: order.escrowAccount.id },
      include: { entries: true, funding: true },
    });
  });
}

export async function releaseFundsInDb(input: {
  milestoneId: string;
  actorId?: string | null;
}) {
  return db.$transaction(async (tx) => {
    const milestone = await tx.orderMilestone.findUnique({
      where: { id: input.milestoneId },
      include: { order: { include: { escrowAccount: true } } },
    });
    if (!milestone) throw new Error("Milestone tidak ditemukan");
    if (milestone.status === "RELEASED")
      throw new Error("Milestone sudah dirilis");
    if (milestone.status !== "QC" && milestone.status !== "DISPUTED") {
      throw new Error("Milestone belum siap rilis");
    }
    if (!milestone.order.escrowAccount)
      throw new Error("Escrow account tidak ditemukan");

    const account = milestone.order.escrowAccount;
    const funding = await tx.funding.findUnique({
      where: { escrowAccountId: account.id },
    });
    if (funding?.status !== "FUNDED") throw new Error("Order belum didanai");
    const commissionPercent = (
      await tx.platformConfig.findUnique({ where: { id: "default" } })
    )?.commissionPercent;
    if (commissionPercent == null)
      throw new Error("Konfigurasi komisi tidak tersedia");

    const amount = milestone.order.totalAmount;
    const commission = (amount * BigInt(commissionPercent)) / BigInt(100);
    const payout = amount - commission;
    if (account.balance < payout)
      throw new Error("Saldo escrow tidak mencukupi");

    await tx.escrowLedgerEntry.createMany({
      data: [
        {
          escrowAccountId: account.id,
          type: "RELEASE",
          amount: payout,
          balanceBefore: account.balance,
          balanceAfter: account.balance - payout,
          referenceId: milestone.id,
          idempotencyKey: `release:${milestone.id}`,
          createdBy: input.actorId ?? null,
        },
        {
          escrowAccountId: account.id,
          type: "FEE",
          amount: commission,
          balanceBefore: account.balance - payout,
          balanceAfter: BigInt(0),
          referenceId: milestone.id,
          idempotencyKey: `fee:${milestone.id}`,
          createdBy: input.actorId ?? null,
        },
      ],
      skipDuplicates: true,
    });
    await tx.escrowAccount.update({
      where: { id: account.id },
      data: { balance: BigInt(0) },
    });
    await tx.order.update({
      where: { id: milestone.orderId },
      data: { escrowStatus: "RELEASED", status: "COMPLETED" },
    });
    return tx.orderMilestone.update({
      where: { id: milestone.id },
      data: { status: "RELEASED", completedAt: new Date() },
    });
  });
}

export async function upsertPayoutAccount(
  organizationId: string,
  input: { bank: string; accountNumber: string; ownerName: string }
) {
  const existing = await db.payoutAccount.findFirst({
    where: { organizationId },
  });
  if (existing) {
    return db.payoutAccount.update({ where: { id: existing.id }, data: input });
  }
  return db.payoutAccount.create({ data: { organizationId, ...input } });
}
