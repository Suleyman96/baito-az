import type { JobCard } from "@baito/contracts";

import { useStrings } from "@/i18n";
import { formatPay, isPayByAgreement } from "@/jobs/format-job";

import { Text, type TextProps } from "./text";

type PayAmountProps = Omit<TextProps, "children" | "weight"> & { job: Pick<JobCard, "pay" | "employmentType"> };

/** "45 ₼" */
export function PayAmount({ job, ...props }: PayAmountProps) {
  const strings = useStrings();
  return (
    <Text weight="800" {...props}>
      {formatPay(job, strings)}
    </Text>
  );
}

/** "45 ₼ / gün", with the amount in the given size */
export function Pay({ job, variant }: Pick<PayAmountProps, "job" | "variant">) {
  const strings = useStrings();
  return (
    <Text variant="small" color="textSecondary">
      <PayAmount job={job} variant={variant} />
      {!isPayByAgreement(job.pay) && ` / ${strings.payPeriod[job.pay.period]}`}
    </Text>
  );
}
