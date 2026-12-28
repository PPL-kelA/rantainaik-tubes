import { auth } from "@/lib/auth";
import { requireRole } from "@/modules/auth/rules";
import { redirect } from "next/navigation";
import { listBugReportsForUser, listHelpEntries } from "@/modules/help/repo";
import { HelpCenterClient } from "@/components/domain/HelpCenterClient";

export const dynamic = "force-dynamic";

export default async function IndustriHelpPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/industri/bantuan");
  try {
    requireRole(session.user.role, ["INDUSTRY"]);
  } catch {
    redirect("/?error=unauthorized");
  }

  const [entries, tickets] = await Promise.all([
    listHelpEntries("INDUSTRY"),
    listBugReportsForUser({ role: "INDUSTRY", userId: session.user.id }),
  ]);

  return (
    <HelpCenterClient
      viewerRole="INDUSTRY"
      initialEntries={entries}
      initialTickets={tickets}
    />
  );
}
