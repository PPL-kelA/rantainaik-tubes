"use server";

import { auth } from "@/lib/auth";
import {
  listNotificationsForUser,
  type InboxNotification,
} from "./service";

export async function getMyNotificationsAction(): Promise<{
  success: boolean;
  items: InboxNotification[];
  error?: string;
}> {
  try {
    const session = await auth();
    if (!session?.user?.id || !session.user.role) {
      return { success: false, items: [], error: "Sesi tidak valid" };
    }

    const items = await listNotificationsForUser({
      role: session.user.role as "INDUSTRY" | "UMKM" | "ADMIN",
      organizationId: session.user.organizationId ?? null,
      organizationName: session.user.organizationName ?? null,
    });

    return { success: true, items };
  } catch (err) {
    console.error("[notifications] gagal memuat notifikasi:", err);
    return {
      success: false,
      items: [],
      error: "Gagal memuat notifikasi",
    };
  }
}
