import type { ApplicationStatusValue } from "@/lib/applications";
import { Badge, type BadgeTone } from "./ui";

const TONE: Record<ApplicationStatusValue, BadgeTone> = { NEW: "info", REVIEWED: "neutral", ACCEPTED: "success", REJECTED: "error", WITHDRAWN: "neutral" };

export function ApplicationStatusBadge({ status, label }: { status: ApplicationStatusValue; label: string }) {
  return <Badge result tone={TONE[status]}>{label}</Badge>;
}
