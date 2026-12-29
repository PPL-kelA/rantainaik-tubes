import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { listAuditLogs } from "@/modules/audit/repo";
import { PageHeader, StatusBadge } from "@/components/ui";
import { AdminAuditClient } from "./AdminAuditClient";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/admin/audit");
  try {
    requireRole(session.user.role, ["ADMIN"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const [logs, users] = await Promise.all([
    listAuditLogs({ limit: 300 }),
    db.user.findMany({
      select: { id: true, email: true, role: true },
    }),
  ]);

  const userMap = new Map(users.map((u) => [u.id, `${u.email} (${u.role})`]));

  const serializedLogs = logs.map((log) => ({
    id: log.id,
    entity: log.entity,
    entityId: log.entityId,
    action: log.action,
    actorLabel: log.actorId
      ? (userMap.get(log.actorId) ?? log.actorId)
      : "Sistem Otomatis",
    details:
      log.details && typeof log.details === "object"
        ? JSON.stringify(log.details, null, 2)
        : log.details != null
          ? String(log.details)
          : null,
    createdAt: log.createdAt.toISOString(),
  }));

  return (
    <div className="bg-white border border-[#E5E7EB]">
      <PageHeader
        category="Keamanan & Kepatuhan (T17.4)"
        title="Audit Log Aktivitas Sistem"
        description="Riwayat perubahan status penting, transaksi escrow, sengketa, ulasan, dan pembaruan skor yang tercatat secara append-only."
        actions={
          <StatusBadge variant="info" className="font-mono text-xs">
            {serializedLogs.length} entri terbaru
          </StatusBadge>
        }
      />
      <AdminAuditClient logs={serializedLogs} />
    </div>
  );
}
