import { toFieldErrors, type FieldErrorKey } from "@baito/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import type { z } from "zod";

import { ApiError, errorText, fieldErrorText } from "@/api/errors";
import { useStrings } from "@/i18n";

import type { LoginResult } from "./actions";
import { continueAfterLogin } from "./require-login";

type AuthFormOptions<Values, Result> = {
  /** The contract's rules, so the form and the server agree */
  schema: z.ZodType<unknown, unknown>;
  submit: (values: Values) => Promise<Result>;
  /** Problems of other fields are shown under the button */
  fields: readonly string[];
};

/** Checks a form before it is sent and turns every problem into a text at the right place */
export function useAuthForm<Values extends object, Result>({ schema, submit, fields }: AuthFormOptions<Values, Result>) {
  const strings = useStrings();
  const [problems, setProblems] = useState<Record<string, FieldErrorKey>>({});
  const mutation = useMutation({
    mutationFn: submit,
    onError: (error) => setProblems(error instanceof ApiError ? error.fields : {}),
  });

  function send(values: Values, options?: { onSuccess: (result: Result) => void }) {
    if (mutation.isPending) return;
    mutation.reset();
    const checked = schema.safeParse(values);
    setProblems(checked.success ? {} : toFieldErrors(checked.error));
    if (checked.success) mutation.mutate(values, options);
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
    fieldError: (field: string) => (problems[field] ? fieldErrorText(problems[field], strings) : undefined),
    /** Typing in a field takes back what was said about it */
    clearFieldError: (field: string) =>
      setProblems((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== field))),
  };
}

/** Takes the user back to where they were asked to log in, or tells an employer about the website */
export function useAfterLogin() {
  const router = useRouter();
  const [websiteOnly, setWebsiteOnly] = useState(false);

  function finish(result: LoginResult) {
    if (result === "websiteOnly") return setWebsiteOnly(true);
    continueAfterLogin();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }
  return { finish, websiteOnly };
}
