import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { AdminLedgerClient } from "./AdminLedgerClient";
import { listAdminLedger } from "@/modules/escrow/repo";

export const dynamic = "force-dynamic";

export default async function AdminLedgerPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=/admin/ledger");
  }

  try {
    requireRole(session.user.role, ["ADMIN"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const { entries, totalHeld, totals } = await listAdminLedger();
  const ledger = entries.map((entry) => {
    const order = entry.escrowAccount.order;
    const industryName = order.rfq.industryOrg.name;
    const supplierName = order.umkmOrg.name;
    const payerName =
      entry.type === "FUND_IN" ? industryName : "Escrow platform";
    const payeeName =
      entry.type === "FUND_IN"
        ? "Escrow platform"
        : entry.type === "FEE"
          ? "Platform"
          : entry.type === "REFUND"
            ? industryName
            : entry.type === "RELEASE"
              ? supplierName
              : "Sesuai referensi transaksi";
    return {
      id: entry.id,
      idempotencyKey: entry.idempotencyKey,
      type: entry.type,
      orderNumber: order.orderNumber,
      rfqTitle: order.rfq.title,
      payerName,
      payeeName,
      amount: entry.amount.toString(),
      createdAt: entry.createdAt.toISOString(),
    };
  });

  return (
    <AdminLedgerClient
      ledger={ledger}
      totalHeld={totalHeld.toString()}
      totals={{
        deposit: totals.deposit.toString(),
        released: totals.released.toString(),
        commission: totals.commission.toString(),
        refunded: totals.refunded.toString(),
      }}
    />
  );
}
