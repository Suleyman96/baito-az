"use client";

import type { ComponentProps } from "react";

/** A form for a server action without an answer, e.g. a "Close" button. See useFormAction for why it is not given to <form> directly. */
export function ActionForm({ action, ...form }: Omit<ComponentProps<"form">, "action"> & { action: (formData: FormData) => Promise<void> }) {
  return <form action={(formData) => action(formData)} {...form} />;
}
