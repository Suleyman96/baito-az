import { knownStatus, statusLook } from "@/applications/status";
import { Tag } from "@/components/tag";
import { useStrings } from "@/i18n";

/** The status in the employer's words: what the applicant sent waits for them */
export function ReceivedStatusTag({ status }: { status: string }) {
  const { hiring } = useStrings();
  return <Tag label={hiring.status[knownStatus(status)]} {...statusLook(status)} />;
}
