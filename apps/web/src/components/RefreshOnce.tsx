"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Loads the page's data again, once. For a page that marks something as seen while it is made: the header and the tab
 * bar around it are older than that and would keep their badge. Leave it out when nothing was new, or it never ends.
 */
export function RefreshOnce() {
  const { refresh } = useRouter();
  useEffect(() => refresh(), [refresh]);
  return null;
}
