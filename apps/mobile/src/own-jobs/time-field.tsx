import { FormField } from "@/components/form-field";
import { useStrings } from "@/i18n";

import { typeTime } from "./form-values";

type TimeFieldProps = { value: string; onChange: (time: string) => void; error?: string };

/** When the work starts, typed with digits only */
export function TimeField({ value, onChange, error }: TimeFieldProps) {
  const { form: texts } = useStrings().ownJobs;
  return (
    <FormField
      label={texts.startTime}
      hint={texts.startTimeHint}
      // "Choose a date and time" would be odd under a time that is there, but wrong
      error={error && value ? texts.timeInvalid : error}
      value={value}
      onChangeText={(text) => onChange(typeTime(text))}
      keyboardType="number-pad"
      maxLength={5}
    />
  );
}
