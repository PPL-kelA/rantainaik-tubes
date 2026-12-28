import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listBugReportsForUser, listHelpEntries } from "@/modules/help/repo";
import { HelpCenterClient } from "@/components/domain/HelpCenterClient";

export const dynamic = "force-dynamic";

export default async function UmkmHelpPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/umkm/bantuan");
  try {
    requireRole(session.user.role, ["UMKM"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const [entries, tickets] = await Promise.all([
    listHelpEntries("UMKM"),
    listBugReportsForUser({ role: "UMKM", userId: session.user.id }),
  ]);

  return (
    <HelpCenterClient
      viewerRole="UMKM"
      initialEntries={entries}
      initialTickets={tickets}
    />
  );
}
