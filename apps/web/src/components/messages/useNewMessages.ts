"use client";

import { useCallback, useEffect, useRef } from "react";
import { nextPoll, type ShownMessage } from "@/lib/messages";

export type Answer = { userId: string; canSend: boolean; full: boolean; messages: ShownMessage[] };

/** One request for messages; null when there is no answer (no internet, logged out, conversation gone) */
export async function fetchMessages(partnerId: string, query: Record<string, string | number>): Promise<Answer | null> {
  try {
    const response = await fetch(`/api/messages/${encodeURIComponent(partnerId)}?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`, { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Asks for new messages while the conversation is open and someone is there (nextPoll), and when they come back to it.
 * Returns a function that asks at once.
 */
export function useNewMessages({ partnerId, lang, userId, after, onAnswer }: { partnerId: string; lang: string; userId: string; /** The newest one that is on the page */ after: number; onAnswer: (answer: Answer) => void }) {
  const latest = useRef({ after, onAnswer });
  const askNow = useRef<() => void>(undefined);
  useEffect(() => {
    latest.current = { after, onAnswer };
  }, [after, onAnswer]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ended = false;
    let asking = false;
    let again = false;
    let activeAt = Date.now();
    let messageAt = Date.now();

    function plan() {
      clearTimeout(timer);
      if (ended || document.visibilityState !== "visible") return;
      const wait = nextPoll({ sinceMessage: Date.now() - messageAt, sinceActivity: Date.now() - activeAt });
      if (wait !== null) timer = setTimeout(ask, wait);
    }

    async function ask() {
      if (ended) return;
      // One at a time. What was sent meanwhile needs a request of its own
      if (asking) {
        again = true;
        return;
      }
      asking = true;
      clearTimeout(timer);
      const answer = await fetchMessages(partnerId, { after: latest.current.after, lang });
      asking = false;
      if (ended) return;
      // Someone else has logged in here meanwhile
      if (answer && answer.userId !== userId) {
        ended = true;
        return;
      }
      if (answer) {
        if (answer.messages.length > 0) messageAt = Date.now();
        latest.current.onAnswer(answer);
      }
      if (again || answer?.full) {
        again = false;
        // After the page has taken the answer in
        timer = setTimeout(ask, 50);
      } else plan();
    }

    askNow.current = () => {
      activeAt = messageAt = Date.now();
      void ask();
    };
    const onReturn = () => {
      activeAt = Date.now();
      if (document.visibilityState === "visible") void ask();
      else clearTimeout(timer);
    };
    const onActivity = () => {
      const wait = nextPoll({ sinceMessage: Date.now() - messageAt, sinceActivity: Date.now() - activeAt });
      activeAt = Date.now();
      // It had stopped
      if (wait === null) void ask();
    };
    plan();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("online", onReturn);
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    return () => {
      ended = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("online", onReturn);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
    };
  }, [partnerId, lang, userId]);

  return useCallback(() => askNow.current?.(), []);
}
