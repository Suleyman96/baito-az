import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { linkClass } from "./ui";

/** The way back to the list a page belongs to. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={linkClass}>
      <ArrowLeft className="size-4.5" aria-hidden />
      {label}
    </Link>
  );
}
