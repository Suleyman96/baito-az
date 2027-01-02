import { ChoiceField } from "@/components/choice-field";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { useStrings } from "@/i18n";

import { monthlyPeriods, oneDayPeriods } from "./form-values";
import type { JobFieldsProps } from "./job-form";

/** One exact amount for a one-day job, otherwise from and up to */
export function PayFields({ values, change, errorOf }: JobFieldsProps) {
  const { ownJobs, payFilter } = useStrings();
  const { form: texts } = ownJobs;
  const amountField = (name: "amount" | "payMin" | "payMax", field: "payMin" | "payMax") => ({
    value: values[name],
    onChangeText: (value: string) => change(field, { [name]: value }),
    error: errorOf(field),
    keyboardType: "decimal-pad" as const,
    maxLength: 10,
  });

  return (
    <FormSection title={texts.pay}>
      {values.employmentType === "ONE_DAY" ? (
        <>
          <ChoiceField
            label={texts.payPeriod}
            options={oneDayPeriods.map((period) => ({ value: period, label: payFilter[period] }))}
            value={values.amountPeriod}
            onChange={(amountPeriod) => change("payPeriod", { amountPeriod })}
          />
          <FormField label={texts.payAmount} hint={texts.payHint} {...amountField("amount", "payMin")} />
        </>
      ) : (
        <>
          <ChoiceField
            label={texts.payPeriod}
            options={monthlyPeriods.map((period) => ({ value: period, label: payFilter[period] }))}
            value={values.salaryPeriod}
            onChange={(salaryPeriod) => change("payPeriod", { salaryPeriod })}
          />
          <FormField label={texts.payMin} {...amountField("payMin", "payMin")} />
          <FormField label={texts.payMax} hint={texts.payHint} {...amountField("payMax", "payMax")} />
        </>
      )}
    </FormSection>
  );
}
