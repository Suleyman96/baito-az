"use client";

import { useActionState } from "react";

/**
 * useActionState for a server action. Every form with an answer (an error, "saved") uses this one.
 *
 * The action is called from a function in the browser and not given to the form directly. A form sent before the page's
 * scripts have started is then kept by React, with what was typed, and sent when they have. Given directly, the browser
 * would post it and get a blank page: Next leaves the prerendered part out of the answer to such a post unless the
 * action redirects (https://github.com/vercel/next.js/issues/99756).
 */
export function useFormAction<State>(action: (previous: State | undefined, formData: FormData) => Promise<State | undefined>) {
  return useActionState<State | undefined, FormData>((previous, formData) => action(previous as State | undefined, formData), undefined);
}
