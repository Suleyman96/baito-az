import { RefreshOnce } from "@/components/RefreshOnce";
import { getCurrentUser } from "@/lib/auth/session";
import { markRead } from "@/server/services/notifications";

/** The viewer opened a job that an alert told them about: that notification is read. Shows nothing. */
export async function SeenJob({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (user?.role !== "SEEKER") return null;
  const seen = await markRead(user, { type: "NEW_JOB", jobId: (await params).id });
  return seen > 0 && <RefreshOnce />;
}
