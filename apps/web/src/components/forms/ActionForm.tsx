"use client";

import type { ComponentProps } from "react";
import { keepFocus } from "@/lib/keep-focus";

/** A form for a server action without an answer, e.g. a "Close" button. See useFormAction for why it is not given to <form> directly. */
export function ActionForm({ action, ...form }: Omit<ComponentProps<"form">, "action"> & { action: (formData: FormData) => Promise<void> }) {
  const send = async (formData: FormData) => {
    const focus = keepFocus();
    try {
      await action(formData);
    } finally {
      focus.done();
    }
  };
  return <form action={send} {...form} />;
}
