"use client";

import { ArrowDown, ArrowLeft, RotateCw, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { announce } from "@/lib/announce";
import { markMessagesRead, sendMessage } from "@/lib/message-actions";
import { lastWithoutGap, mergeMessages, MESSAGE_MAX, type MessageErrorKey, type ShownMessage } from "@/lib/messages";
import { Avatar } from "../Avatar";
import { ReportButton, type ReportTexts } from "../ReportButton";
import { buttonClass, inputClass, noticeClass } from "../ui";
import { fetchMessages, useNewMessages, type Answer } from "./useNewMessages";
import { useScreenAboveKeyboard } from "./useScreenAboveKeyboard";

type Problem = MessageErrorKey | "offline";
/** Written here and not among the saved ones yet */
type Unsaved = { key: string; text: string; error?: Problem };

type ChatProps = {
  lang: Locale;
  texts: { messages: Dictionary["messages"]; report: ReportTexts };
  userId: string;
  partner: { id: string; name: string; avatarId: string | null };
  jobTitle: string | null;
  canSend: boolean;
  /** The viewer had read up to this number */
  readSeq: number;
  /** The newest ones */
  messages: ShownMessage[];
};

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** A conversation: the whole screen on a phone, a panel on wider ones. */
export function Chat({ lang, texts, userId, partner, jobTitle, readSeq, ...first }: ChatProps) {
  const m = texts.messages;
  const [loaded, setLoaded] = useState<ShownMessage[]>([]);
  const [unsaved, setUnsaved] = useState<Unsaved[]>([]);
  const [open, setOpen] = useState(first.canSend);
  const [older, setOlder] = useState<"idle" | "loading" | "failed">("idle");
  const [away, setAway] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useScreenAboveKeyboard(screen);
  // Hides the header and the tab bar on phones (globals.css). Not with :has(): Next.js keeps a page that was left in the document
  useEffect(() => {
    document.body.setAttribute("data-chat", "");
    return () => document.body.removeAttribute("data-chat");
  }, []);

  // The page is drawn anew now and then (RefreshOnce, the header's numbers) and then brings the newest ones itself
  const messages = useMemo(() => mergeMessages(first.messages, loaded), [first.messages, loaded]);
  const saved = useMemo(() => new Set(messages.map(({ clientKey }) => clientKey)), [messages]);
  const waiting = unsaved.filter(({ key }) => !saved.has(key));
  const last = lastWithoutGap(messages);
  const canSend = open && first.canSend;

  const toEnd = () => list.current?.scrollTo({ top: 0 });

  const onAnswer = useCallback(
    (answer: Answer) => {
      setOpen(answer.canSend);
      if (answer.messages.length === 0) return;
      setLoaded((before) => mergeMessages(before, answer.messages));
      const theirs = answer.messages.filter(({ mine }) => !mine);
      if (theirs.length === 0) return;
      announce(theirs.map(({ text }) => m.incoming.replace("{name}", partner.name).replace("{text}", text ?? m.deleted)).join(" "));
      if (list.current && list.current.scrollTop < -80) setNewBelow(true);
    },
    [m, partner.name],
  );
  const askNow = useNewMessages({ partnerId: partner.id, lang, userId, after: last, onAnswer });

  // Read once it is on a screen that someone looks at
  const marked = useRef(readSeq);
  useEffect(() => {
    const mark = () => {
      if (document.visibilityState !== "visible" || last <= marked.current) return;
      const before = marked.current;
      marked.current = last;
      markMessagesRead(partner.id, last).catch(() => {
        // No internet: the next message or visit does it
        marked.current = before;
      });
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [last, partner.id]);

  async function deliver(key: string, text: string) {
    let error: Problem | undefined;
    try {
      ({ error } = await sendMessage(partner.id, text, key));
    } catch {
      error = navigator.onLine ? "failed" : "offline";
    }
    if (error === "closed") setOpen(false);
    if (error) setUnsaved((before) => before.map((each) => (each.key === key ? { ...each, error } : each)));
    else askNow();
  }

  function send(typed: string) {
    const text = typed.trim();
    if (!text) return;
    const key = newKey();
    setUnsaved((before) => [...before, { key, text }]);
    toEnd();
    void deliver(key, text);
  }

  function submit() {
    const { current } = field;
    if (!current) return;
    if (current.value.trim().length > MESSAGE_MAX) {
      setTooLong(true);
      current.focus();
      return;
    }
    send(current.value);
    current.value = "";
    fitHeight(current);
    current.focus();
  }

  function retry({ key, text }: Unsaved) {
    setUnsaved((before) => before.map((each) => (each.key === key ? { key, text } : each)));
    void deliver(key, text);
  }

  // On a touch screen Enter makes a new line, as people know it from other apps: there is no Shift key to hold
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !matchMedia("(pointer: fine)").matches) return;
    e.preventDefault();
    submit();
  }

  async function loadOlder() {
    setOlder("loading");
    const answer = await fetchMessages(partner.id, { before: messages[0].seq, lang });
    if (answer?.userId === userId) setLoaded((before) => mergeMessages(answer.messages, before));
    setOlder(answer ? "idle" : "failed");
  }

  return (
    <div
      ref={screen}
      className="mx-auto flex max-w-3xl flex-col bg-background short:static! short:h-auto! max-md:fixed max-md:inset-x-0 max-md:top-(--chat-top,0px) max-md:z-40 max-md:h-(--chat-height,100dvh) md:h-[calc(100dvh-10rem)] md:min-h-96 md:rounded-card md:border md:border-line md:bg-surface"
    >
      <div className="flex items-center gap-3 border-b border-line px-2 py-2.5 sm:px-4 max-md:pt-[calc(0.625rem+env(safe-area-inset-top))]">
        <Link
          href={`/${lang}/my/messages`}
          aria-label={m.all}
          title={m.all}
          className="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-6" strokeWidth={1.75} aria-hidden />
        </Link>
        <Avatar name={partner.name} imageId={partner.avatarId} size="md" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-body-strong">{partner.name}</h1>
          {jobTitle && <p className="truncate text-small text-muted">{jobTitle}</p>}
        </div>
        {messages.some(({ mine, text }) => !mine && text) && (
          <ReportButton lang={lang} targetType="USER" targetId={partner.id} subject={partner.name} texts={texts.report} chatNote={m.reportNote} />
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        {/* Drawn from its end: it starts at the newest message, and older ones on top move nothing */}
        <div
          ref={list}
          tabIndex={0}
          role="region"
          aria-label={m.title}
          onScroll={(e) => {
            const up = e.currentTarget.scrollTop < -80;
            setAway(up);
            if (!up) setNewBelow(false);
          }}
          className="flex h-full flex-col-reverse overflow-y-auto overscroll-contain px-4 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent short:h-auto sm:px-6"
        >
          <div className="space-y-2">
            {messages[0]?.seq > 1 && (
              <div className="pb-2 text-center">
                <button type="button" onClick={loadOlder} disabled={older === "loading"} className={buttonClass.small}>
                  {m.older}
                </button>
                {older === "failed" && (
                  <p role="alert" className="mt-2 text-small font-semibold text-error">
                    {m.errors.failed}
                  </p>
                )}
              </div>
            )}
            {messages.length === 0 && waiting.length === 0 && <p className={`${noticeClass.info} text-center`}>{m.emptyChat}</p>}
            <ol className="space-y-2">
              {messages.map(({ seq, mine, text, time, day }, i) => (
                <li key={seq} className="space-y-2">
                  {messages[i - 1]?.day !== day && <p className="py-2 text-center text-small text-muted">{day}</p>}
                  <Bubble mine={mine} who={mine ? m.you : `${partner.name}:`}>
                    {text === null ? <span className="italic text-muted">{m.deleted}</span> : text}
                    <span className="ml-2 inline-block text-xs text-muted">{time}</span>
                  </Bubble>
                </li>
              ))}
              {waiting.map((message) => (
                <li key={message.key}>
                  <Bubble mine who={m.you}>
                    {message.text}
                    {!message.error && <span className="ml-2 inline-block text-xs text-muted">{m.sending}</span>}
                  </Bubble>
                  {message.error && (
                    <div role="alert" className="mt-1 flex flex-wrap items-center justify-end gap-x-3 text-small text-error">
                      <p className="font-semibold">{m.errors[message.error]}</p>
                      {message.error !== "closed" && message.error !== "tooLong" && (
                        <button type="button" onClick={() => retry(message)} className={buttonClass.small}>
                          <RotateCw className="size-4" aria-hidden />
                          {m.retry}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
        {away && newBelow && (
          <button type="button" onClick={toEnd} className={`${buttonClass.small} absolute! bottom-3 left-1/2 -translate-x-1/2 border-line!`}>
            <ArrowDown className="size-4" aria-hidden />
            {m.newBelow}
          </button>
        )}
      </div>

      <div className="border-t border-line px-3 py-2.5 sm:px-4 max-md:pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
        {canSend ? (
          <form
            // Only for a message sent before the page's scripts have started (see early-forms.ts): it never gets into an address
            action={(formData) => send(String(formData.get("text") ?? ""))}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="space-y-2"
          >
            {tooLong && (
              <p id="message-error" role="alert" className="text-small font-semibold text-error">
                {m.errors.tooLong}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                ref={field}
                name="text"
                rows={1}
                aria-label={m.label}
                aria-invalid={tooLong}
                aria-describedby={tooLong ? "message-error" : undefined}
                placeholder={m.placeholder}
                autoComplete="off"
                onKeyDown={onKeyDown}
                onChange={(e) => {
                  fitHeight(e.currentTarget);
                  if (tooLong && e.currentTarget.value.trim().length <= MESSAGE_MAX) setTooLong(false);
                }}
                className={`${inputClass} max-h-40 min-w-0 flex-1 resize-none leading-normal`}
              />
              <button type="submit" aria-label={m.send} title={m.send} className={`${buttonClass.primary} size-13 shrink-0 px-0!`}>
                <SendHorizontal className="size-5.5" aria-hidden />
              </button>
            </div>
          </form>
        ) : (
          <p className={noticeClass.info}>{m.errors.closed}</p>
        )}
      </div>
    </div>
  );
}

/** As high as its text, up to the limit in its class */
function fitHeight(field: HTMLTextAreaElement) {
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight + 2}px`;
}

function Bubble({ mine, who, children }: { mine: boolean; /** Sides and colors say it to those who see them */ who: string; children: React.ReactNode }) {
  return (
    <div className={`w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-card px-3.5 py-2 leading-relaxed ${mine ? "ml-auto bg-accent-tint" : "bg-token-surface-muted"}`}>
      <span className="sr-only">{who} </span>
      {children}
    </div>
  );
}
