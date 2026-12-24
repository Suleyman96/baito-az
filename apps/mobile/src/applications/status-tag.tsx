import { Tag } from "@/components/tag";
import { useStrings } from "@/i18n";

import { knownStatus, statusLook } from "./status";

export function StatusTag({ status }: { status: string }) {
  const { applicationStatus } = useStrings();
  return <Tag label={applicationStatus[knownStatus(status)]} {...statusLook(status)} />;
}
