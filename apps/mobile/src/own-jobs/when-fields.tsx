import { Calendar } from "@/components/calendar";
import { FormField } from "@/components/form-field";
import { FormNote } from "@/components/form-note";
import { FormSection } from "@/components/form-section";
import { SelectField } from "@/components/select-field";
import { useStrings } from "@/i18n";
import { addDays, today } from "@/jobs/calendar";
import { formatDate } from "@/jobs/format-job";

import { mostDaysAhead } from "./form-values";
import type { JobFieldsProps } from "./job-form";
import { TimeField } from "./time-field";

/** Day, time and people of a one-day job. The others only say how long they are listed */
export function WhenFields({ values, change, errorOf }: JobFieldsProps) {
  const strings = useStrings();
  const { form: texts } = strings.ownJobs;
  if (values.employmentType !== "ONE_DAY") return <FormNote hint={texts.monthlyNote} />;

  return (
    <FormSection title={texts.when}>
      <SelectField label={texts.date} value={values.workDate ? formatDate(values.workDate, strings).long : ""} error={errorOf("workDate")}>
        {(close) => (
          <Calendar
            value={values.workDate}
            first={today()}
            last={addDays(today(), mostDaysAhead)}
            onPick={(workDate) => {
              change("workDate", { workDate });
              close();
            }}
          />
        )}
      </SelectField>
      <TimeField
        value={values.startTime}
        onChange={(startTime) => {
          change("startTime", { startTime });
          // "This time has passed" is said at the date
          if (values.workDate) change("workDate", {});
        }}
        error={errorOf("startTime")}
      />
      <FormField
        label={texts.duration}
        value={values.duration}
        onChangeText={(duration) => change("durationHours", { duration })}
        error={errorOf("durationHours")}
        keyboardType="number-pad"
        maxLength={2}
      />
      <FormField
        label={texts.workers}
        value={values.workers}
        onChangeText={(workers) => change("workersNeeded", { workers })}
        error={errorOf("workersNeeded")}
        keyboardType="number-pad"
        maxLength={3}
      />
      <FormNote hint={texts.oneDayNote} />
    </FormSection>
  );
}
