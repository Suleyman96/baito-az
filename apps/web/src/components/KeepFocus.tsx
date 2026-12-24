"use client";

import type { ReactNode } from "react";
import { keepFocus } from "@/lib/keep-focus";

/** Around links that take themselves away, such as the chips of chosen filters: the focus goes to the next one. */
export function KeepFocus({ children }: { children: ReactNode }) {
  return (
    // Only listens to the links inside, which keep their own roles
    <div className="contents" onClick={() => keepFocus().done()}>
      {children}
    </div>
  );
}
