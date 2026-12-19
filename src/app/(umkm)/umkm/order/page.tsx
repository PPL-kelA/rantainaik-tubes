import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { listUmkmOrders } from "@/modules/orders/repo";
import { redirect } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function UmkmOrderPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=/umkm/order");
  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const organizationId = session.user.organizationId;
  const orders = organizationId ? await listUmkmOrders(organizationId) : [];

  return (
    <main className="border border-[#E5E7EB] bg-white">
      <div className="p-6 sm:p-8">
        <PageHeader
          title="Order Saya"
          category="Produksi & Escrow"
          description="Pantau sub-order dan timeline milestone milik organisasi Anda."
          className="border-b-0 pb-0"
        />
      </div>
      {orders.length === 0 ? (
        <div className="border-t border-[#E5E7EB] px-6 py-10 text-sm text-[#5B6475]">
          Belum ada sub-order untuk organisasi ini.
        </div>
      ) : (
        orders.map((order) => (
          <section
            key={order.id}
            className="border-t border-[#E5E7EB] px-6 py-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-[#5B6475]">
                  {order.orderNumber}
                </p>
                <h2 className="mt-1 font-heading text-lg font-semibold text-[#0E1422]">
                  {order.rfq.title}
                </h2>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <div className="mt-4 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
              {order.milestones.map((milestone) => (
                <div
                  key={milestone.id}
                  className="flex items-center justify-between py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#0E1422]">
                      {milestone.stage}
                    </p>
                    {milestone.evidenceUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={milestone.evidenceUrl}
                        alt={`Bukti ${milestone.stage}`}
                        className="mt-2 h-24 w-32 object-cover"
                      />
                    )}
                  </div>
                  <StatusBadge status={milestone.status} />
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </main>
  );
}
