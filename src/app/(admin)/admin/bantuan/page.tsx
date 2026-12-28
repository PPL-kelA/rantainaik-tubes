import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listBugReportsForUser, listHelpEntries } from "@/modules/help/repo";
import { HelpCenterClient } from "@/components/domain/HelpCenterClient";

export const dynamic = "force-dynamic";

export default async function AdminHelpPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/admin/bantuan");
  try {
    requireRole(session.user.role, ["ADMIN"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const [entries, tickets] = await Promise.all([
    listHelpEntries("ADMIN"),
    listBugReportsForUser({ role: "ADMIN", userId: session.user.id }),
  ]);

  return (
    <HelpCenterClient
      viewerRole="ADMIN"
      initialEntries={entries}
      initialTickets={tickets}
    />
  );
}
