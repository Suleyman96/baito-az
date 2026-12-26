"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { readNotifications } from "@/server/services/notifications";

/** "Mark all as read" on the list of notifications */
export async function readAllNotifications() {
  const user = await getCurrentUser();
  if (user) await readNotifications(user, { all: true });
  refresh();
}
