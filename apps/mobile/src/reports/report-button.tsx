import type { ReportTarget } from "@baito/contracts";
import { useRouter } from "expo-router";

import { useRequireLogin } from "@/auth/require-login";
import { Button } from "@/components/button";
import { useStrings } from "@/i18n";

type ReportButtonProps = {
  targetType: ReportTarget;
  targetId: string;
  /** What is reported, for screen readers and the form */
  subject: string;
};

export function ReportButton({ targetType, targetId, subject }: ReportButtonProps) {
  const { report } = useStrings();
  const router = useRouter();
  const requireLogin = useRequireLogin();
  return (
    <Button
      variant="link"
      label={report.button}
      accessibilityLabel={`${report.button}: ${subject}`}
      onPress={() =>
        requireLogin(() => router.push({ pathname: "/report", params: { targetType, targetId, subject } }))
      }
    />
  );
}
