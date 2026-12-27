"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Leaves out something of the layout on the one page it leads to */
export function NotOnPage({ path, children }: { path: string; children: ReactNode }) {
  return usePathname() === path ? null : children;
}
