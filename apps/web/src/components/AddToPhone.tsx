"use client";

import { EllipsisVertical, Share, Smartphone } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { buttonClass, dialogClass } from "./ui";

/** Chrome's own question "Install this app?", which a page may ask for. Other browsers have nothing like it */
type InstallQuestion = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    installQuestion?: InstallQuestion;
  }
}

type Phone = "iphone" | "android";

function thisPhone(): Phone | undefined {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return "iphone";
  if (/Android/.test(navigator.userAgent)) return "android";
}

function Steps({ title, icon, steps, note }: { title: string; icon: ReactNode; steps: string[]; note?: string }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-label">
        {icon}
        {title}
      </h3>
      <ol className="list-decimal space-y-2 pl-5">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {note && <p className="text-small text-muted">{note}</p>}
    </section>
  );
}

/**
 * Phone menu: puts the site on the home screen, where it opens like an app. Chrome asks its own question; iPhones and
 * other browsers leave it to the person, so a dialog says how. Not shown in the window of the added site itself.
 */
export function AddToPhone({ t, close }: { t: Dictionary["addToPhone"]; close: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [phone, setPhone] = useState<Phone>();

  async function add() {
    const question = window.installQuestion;
    // It can be asked only once
    window.installQuestion = undefined;
    if (question) {
      try {
        await question.prompt();
        return;
      } catch {
        // Already added or asked: the steps still help
      }
    }
    setPhone(thisPhone());
    dialog.current?.showModal();
  }

  return (
    <div data-keep-open className="[@media(display-mode:standalone)]:hidden">
      <button
        type="button"
        onClick={() => void add()}
        className="flex min-h-11 w-full items-center gap-2 rounded-small px-3 py-2 text-left font-semibold hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Smartphone className="size-5 text-muted" aria-hidden />
        {t.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // Clicking the dimmed area outside the box closes it
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className={`${dialogClass} w-[min(92vw,420px)]`}
      >
        <div className="space-y-5 p-6">
          <div className="space-y-1.5">
            <h2 id={titleId} className="text-title">
              {t.title}
            </h2>
            <p className="text-muted">{t.intro}</p>
          </div>
          {phone !== "android" && (
            <Steps title={t.iphone} icon={<Share className="size-4" aria-hidden />} steps={[t.iphoneShare, t.iphoneAdd, t.iphoneConfirm]} note={t.iphoneNote} />
          )}
          {phone !== "iphone" && (
            <Steps title={t.android} icon={<EllipsisVertical className="size-4" aria-hidden />} steps={[t.androidMenu, t.androidAdd, t.androidConfirm]} />
          )}
          <button type="button" onClick={() => dialog.current?.close()} className={`${buttonClass.secondary} w-full`}>
            {close}
          </button>
        </div>
      </dialog>
    </div>
  );
}
