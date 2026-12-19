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

export async function listAdminLedger() {
  const [entries, balance, ledgerTotals] = await Promise.all([
    db.escrowLedgerEntry.findMany({
      where: { type: { not: "HOLD" } },
      orderBy: { createdAt: "desc" },
      take: 500,
      include: {
        escrowAccount: {
          include: {
            order: {
              include: {
                rfq: { include: { industryOrg: { select: { name: true } } } },
                umkmOrg: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    db.escrowAccount.aggregate({ _sum: { balance: true } }),
    db.escrowLedgerEntry.groupBy({
      by: ["type"],
      _sum: { amount: true },
    }),
  ]);
  const sumFor = (type: string) =>
    ledgerTotals.find((row) => row.type === type)?._sum.amount ?? BigInt(0);
  return {
    entries,
    totalHeld: balance._sum.balance ?? BigInt(0),
    totals: {
      deposit: sumFor("FUND_IN"),
      released: sumFor("RELEASE"),
      commission: sumFor("FEE"),
      refunded: sumFor("REFUND"),
    },
  };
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
