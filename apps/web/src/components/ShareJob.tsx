"use client";

import { Check, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { announce } from "@/lib/announce";

type Props = { title: string; texts: { share: string; copied: string; failed: string }; className: string };

/** Opens the phone's own list of apps to send the page to; where there is none, copies the address. */
export function ShareJob({ title, texts, className }: Props) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(timer);
  }, [note]);

  async function share() {
    // Without what the visitor searched for
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // closed without sending
      }
    }
    const done = await navigator.clipboard.writeText(url).then(() => texts.copied, () => texts.failed);
    setNote(done);
    announce(done);
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={share}
        aria-label={texts.share}
        className="flex size-11.5 items-center justify-center rounded-full bg-background text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {note === texts.copied ? <Check className="size-5.5" aria-hidden /> : <Share2 className="size-5.5" aria-hidden />}
      </button>
      {note && <span className="absolute right-0 top-full mt-2 whitespace-nowrap rounded-small bg-background px-3 py-1.5 text-small font-semibold text-foreground" aria-hidden>{note}</span>}
    </div>
  );
}
