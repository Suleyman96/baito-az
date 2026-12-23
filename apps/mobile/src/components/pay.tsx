import { StyleSheet } from "react-native";

import { useStrings } from "@/i18n";
import { formatAmount } from "@/jobs/format-job";
import type { Job } from "@/jobs/types";
import { systemFont } from "@/theme/fonts";

import { Text, type TextProps } from "./text";

type PayAmountProps = Omit<TextProps, "children" | "weight"> & { job: Job };

/** "45 ₼" */
export function PayAmount({ job, ...props }: PayAmountProps) {
  return (
    <Text weight="800" {...props}>
      {`${formatAmount(job)}\u00A0`}
      {/* Manrope has no manat sign; left to itself, the phone would draw it thin next to the bold number */}
      <Text {...props} style={styles.manat}>
        ₼
      </Text>
    </Text>
  );
}

/** "45 ₼ / gün", with the amount in the given size */
export function Pay({ job, variant }: Pick<PayAmountProps, "job" | "variant">) {
  const strings = useStrings();
  return (
    <Text variant="small" color="textSecondary">
      <PayAmount job={job} variant={variant} />
      {` / ${strings.payPeriod[job.payPeriod]}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  manat: { fontFamily: systemFont, fontWeight: "800" },
});
