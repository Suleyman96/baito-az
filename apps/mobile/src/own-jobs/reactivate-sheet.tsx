import type { BodyOf } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { z } from "zod";

import type { OwnJob } from "@/api/responses";
import { BottomSheet } from "@/components/bottom-sheet";
import { Calendar } from "@/components/calendar";
import { FormFooter } from "@/components/form-footer";
import { FormNote } from "@/components/form-note";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useStrings } from "@/i18n";
import { addDays, today, type Day } from "@/jobs/calendar";
import { formatHours } from "@/jobs/format-job";

import { checkWorkStart, mostDaysAhead } from "./form-values";
import { isJobChanged } from "./queries";
import { TimeField } from "./time-field";

type Body = BodyOf<"reactivateJob">;
type ReactivateSheetProps = {
  visible: boolean;
  job: OwnJob;
  onSend: (body: Body) => Promise<unknown>;
  onDone: () => void;
  onJobChanged: () => void;
  onClose: () => void;
};

const rules = z.custom<Body>().superRefine(({ workDate, startTime }, ctx) => {
  for (const [field, message] of Object.entries(checkWorkStart(workDate, startTime))) ctx.addIssue({ code: "custom", path: [field], message });
});

/** A one-day job goes back on the site only with a new date */
export function ReactivateSheet({ visible, job, onSend, onDone, onJobChanged, onClose }: ReactivateSheetProps) {
  const { ownJobs: texts, filters } = useStrings();
  const [workDate, setWorkDate] = useState<Day | null>(null);
  const [startTime, setStartTime] = useState(formatHours({ workStart: job.workStart, durationHours: null }) ?? "");
  const form = useForm({
    schema: rules,
    submit: (body: Body) =>
      onSend(body).catch((error: unknown) => {
        if (isJobChanged(error)) onJobChanged();
        throw error;
      }),
    fields: ["workDate", "startTime"],
  });

  return (
    <BottomSheet visible={visible} onClose={onClose} title={texts.actions.reactivate} closeLabel={filters.close}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text color="textSecondary">{texts.reactivateOneDayNote}</Text>
        <Calendar
          value={workDate}
          first={today()}
          last={addDays(today(), mostDaysAhead)}
          onPick={(day) => {
            setWorkDate(day);
            form.clearFieldError("workDate");
          }}
        />
        <FormNote error={form.fieldError("workDate")} />
        <TimeField
          value={startTime}
          onChange={(time) => {
            setStartTime(time);
            form.clearFieldError("startTime");
            form.clearFieldError("workDate");
          }}
          error={form.fieldError("startTime")}
        />
        <FormFooter
          error={form.formError}
          submitLabel={texts.reactivateSubmit}
          busy={form.pending}
          onSubmit={() => form.send({ workDate, startTime }, { onSuccess: onDone })}
        />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ content: { paddingBottom: spacing.md } });
