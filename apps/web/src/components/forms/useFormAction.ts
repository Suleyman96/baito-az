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
 */
export function useFormAction<State>(action: (previous: State | undefined, formData: FormData) => Promise<State | undefined>) {
  const focus = useRef<ReturnType<typeof keepFocus>>(undefined);
  const result = useActionState<State | undefined, FormData>(async (previous, formData) => {
    const keeper = keepFocus();
    focus.current = keeper;
    try {
      return await action(previous as State | undefined, formData);
    } finally {
      keeper.done();
    }
  }, undefined);

  const [state] = result;
  useEffect(() => {
    if (state === undefined) return;
    focus.current?.answered();
    // Not again when the page is shown again after a visit to another one
    focus.current = undefined;
  }, [state]);

  return result;
}
