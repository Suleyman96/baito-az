import { toFieldErrors, type FieldErrorKey } from "@baito/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { z } from "zod";

import { ApiError, errorText, fieldErrorText } from "@/api/errors";
import { useRevealError } from "@/components/reveal-error";
import { useStrings } from "@/i18n";

type FormOptions<Values, Result> = {
  /** The contract's rules, so the form and the server agree */
  schema: z.ZodType<unknown, unknown>;
  submit: (values: Values) => Promise<Result>;
  /** Problems of other fields are shown under the button */
  fields: readonly string[];
  /** Words for problems that only this form has, or says in its own way */
  problemTexts?: Partial<Record<FieldErrorKey, string>>;
};

/** Checks a form before it is sent and turns every problem into a text at the right place */
export function useForm<Values extends object, Result>({ schema, submit, fields, problemTexts }: FormOptions<Values, Result>) {
  const common = useStrings();
  const strings = problemTexts ? { ...common, fieldErrors: { ...common.fieldErrors, ...problemTexts } } : common;
  const [problems, setProblems] = useState<Record<string, FieldErrorKey>>({});
  const revealError = useRevealError();
  const mutation = useMutation({
    mutationFn: submit,
    onError: (error) => {
      setProblems(error instanceof ApiError ? error.fields : {});
      revealError?.();
    },
  });

  function send(values: Values, options?: { onSuccess: (result: Result) => void }) {
    if (mutation.isPending) return;
    mutation.reset();
    const checked = schema.safeParse(values);
    setProblems(checked.success ? {} : toFieldErrors(checked.error));
    if (checked.success) mutation.mutate(values, options);
    else revealError?.();
  }

  const atField = Object.keys(problems).some((field) => fields.includes(field));
  const otherProblem = Object.entries(problems).find(([field]) => !fields.includes(field))?.[1];

  function formError() {
    if (mutation.error) return atField ? null : errorText(mutation.error, strings);
    return otherProblem ? fieldErrorText(otherProblem, strings) : null;
  }

  return {
    send,
    pending: mutation.isPending,
    formError: formError(),
    /** In a long form the marked fields may be out of sight */
    hasFieldErrors: atField,
    fieldError: (field: string) => (problems[field] ? fieldErrorText(problems[field], strings) : undefined),
    /** Typing in a field takes back what was said about it */
    clearFieldError: (field: string) =>
      setProblems((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== field))),
  };
}
