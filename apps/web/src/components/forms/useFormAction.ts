"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepFocus } from "@/lib/keep-focus";

/**
 * useActionState for a server action. Every form with an answer (an error, "saved") uses this one.
 *
 * The action is called from a function in the browser and not given to the form directly. A form sent before the page's
 * scripts have started is then kept by React, with what was typed, and sent when they have. Given directly, the browser
 * would post it and get a blank page: Next leaves the prerendered part out of the answer to such a post unless the
 * action redirects (https://github.com/vercel/next.js/issues/99756).
 *
 * The keyboard's focus goes to the answer, see keepFocus.
 *
 * The last part of the result is the number of answers so far, for the form's `key` where the answer brings back the
 * values: React empties the fields after every action, selects with a value of their own included. A form mounted anew
 * takes the returned values, also when they are the same as the time before.
 */
export function useFormAction<State>(submit: (previous: State | undefined, formData: FormData) => Promise<State | undefined>) {
  const focus = useRef<ReturnType<typeof keepFocus>>(undefined);
  const [{ state, answers }, action, pending] = useActionState<{ state: State | undefined; answers: number }, FormData>(async (previous, formData) => {
    const keeper = keepFocus();
    focus.current = keeper;
    try {
      return { state: await submit(previous.state as State | undefined, formData), answers: previous.answers + 1 };
    } finally {
      keeper.done();
    }
  }, { state: undefined, answers: 0 });

  useEffect(() => {
    if (state === undefined) return;
    focus.current?.answered();
    // Not again when the page is shown again after a visit to another one
    focus.current = undefined;
  }, [state]);

  return [state, action, pending, answers] as const;
}
