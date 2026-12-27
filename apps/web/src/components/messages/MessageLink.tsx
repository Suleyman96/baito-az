import { MessageCircle } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { linkClass } from "../ui";

/** "Write a message" to someone the viewer hired, or who hired them */
export function MessageLink({ lang, dict, to, name, className = linkClass }: { lang: Locale; dict: Dictionary; /** Their user id */ to: string; /** For screen readers, in a list */ name: string; className?: string }) {
  return (
    <Link href={`/${lang}/my/messages/${to}`} className={className}>
      <MessageCircle className="size-4.5 shrink-0" aria-hidden />
      {dict.messages.write}
      <span className="sr-only">: {name}</span>
    </Link>
  );
}
