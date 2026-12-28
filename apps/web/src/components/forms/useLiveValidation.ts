"use client";

import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { readCode } from "@/lib/code-input";
import { EMAIL, isCompanyName, isJobTitle, isPersonName, normalizePhone, normalizeWhatsApp, parseAmount, passwordProblem } from "@/lib/validation-rules";

// Live checks for a form, in the browser, on top of the server's (which still decide). A field is checked
// when the user leaves it; while they type, a shown error is updated and disappears as soon as the value
// is valid, which also hides the server's error for that field. Sending a form with invalid fields is
// stopped, and the first one gets the focus.
//
// Fields use the HTML rules (required, type="email", minLength, maxLength, min, max) plus:
// - data-check: a rule of validation-rules.ts, the same one the server uses (see CHECKS)
// - data-error: the message for an invalid value
// - data-error-long: the message for a password that is too long, which "at least 8 characters" would not explain
// - data-required: the message for an empty required field, when the general "fill in this field" does not fit
//   (e.g. the terms checkbox)
// - data-allow: the characters that may be typed, as a regex class; anything else is dropped as it is typed

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

// Each passes an empty value: whether a field may be empty is up to "required"
const CHECKS: Record<string, (value: string) => boolean> = {
  name: (v) => !v.trim() || isPersonName(v),
  company: (v) => !v.trim() || isCompanyName(v),
  jobTitle: (v) => !v.trim() || isJobTitle(v),
  phone: (v) => !v.trim() || normalizePhone(v) !== null,
  whatsapp: (v) => !v.trim() || normalizeWhatsApp(v) !== null,
  email: (v) => !v.trim() || EMAIL.test(v.trim()),
  code: (v) => !v.trim() || readCode(v) !== null,
  amount: (v) => parseAmount(v) !== undefined,
  password: (v) => !v || passwordProblem(v) === null,
};

const isControl = (el: EventTarget): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;

/** Fields hidden on the page (e.g. the other job type's section) are not the user's to fill in */
const checkable = (el: Control) => el.name !== "" && el.type !== "hidden" && !el.disabled && el.getClientRects().length > 0;

/** The message for a field's current value, or null when it is fine */
function problem(el: Control, required: string): string | null {
  const check = el.dataset.check && CHECKS[el.dataset.check];
  if (check) el.setCustomValidity(check(el.value) ? "" : "invalid");
  if (el.validity.valid) return null;
  if (el.validity.valueMissing) return el.dataset.required ?? required;
  if (el.dataset.errorLong && passwordProblem(el.value) === "passwordLong") return el.dataset.errorLong;
  return el.dataset.error ?? required;
}

/** Drops characters the field does not take (data-allow), keeping the caret where it was */
function filterTyped(el: Control) {
  const allow = el.dataset.allow;
  if (!allow || !(el instanceof HTMLInputElement)) return;
  const kept = el.value.replace(new RegExp(`[^${allow}]`, "gu"), "");
  if (kept === el.value) return;
  const caret = (el.selectionStart ?? el.value.length) - (el.value.length - kept.length);
  el.value = kept;
  el.setSelectionRange(Math.max(caret, 0), Math.max(caret, 0));
}

/**
 * `reset` is the form's last server result: a new one starts the checks over, so its errors show.
 * `error(field, serverError)` gives what to show under a field.
 */
export function useLiveValidation(reset: unknown, required: string) {
  const [shown, setShown] = useState<Record<string, string | null>>({});
  const [result, setResult] = useState(reset);
  if (result !== reset) {
    setResult(reset);
    setShown({});
  }
  const show = (name: string, message: string | null) => setShown((s) => (s[name] === message && name in s ? s : { ...s, [name]: message }));

  // A message moves what is below it. When the field is left by pressing something, the message waits for the end of
  // the press: the button or checkbox would otherwise slip away from under the pointer and the click be lost
  const pressing = useRef(false);
  const waiting = useRef<(() => void)[]>([]);
  useEffect(() => {
    const press = (e: MouseEvent) => {
      // A press that opens the context menu may never report its end
      if (e.button === 0 && !e.ctrlKey) pressing.current = true;
    };
    const release = (e: Event) => {
      // A text field reports its change as it is left, in the middle of the press
      if (!pressing.current || (e.type === "change" && !(e.target instanceof HTMLSelectElement))) return;
      // After the click event, which follows the release
      setTimeout(() => {
        pressing.current = false;
        waiting.current.splice(0).forEach((showNow) => showNow());
      });
    };
    // Neither may one on a native select: a choice in it or a key ends the press as well
    const ends = ["mouseup", "dragend", "change", "keydown"];
    document.addEventListener("mousedown", press, true);
    ends.forEach((end) => document.addEventListener(end, release, true));
    return () => {
      document.removeEventListener("mousedown", press, true);
      ends.forEach((end) => document.removeEventListener(end, release, true));
    };
  }, []);

  return {
    error: (field: string, serverError?: string) => (field in shown ? (shown[field] ?? undefined) : serverError),
    formProps: {
      // The browser's own bubbles are replaced by the messages under the fields
      noValidate: true,
      onBlur(e: FocusEvent<HTMLFormElement>) {
        const el = e.target;
        if (!isControl(el) || !checkable(el)) return;
        const check = () => el.isConnected && show(el.name, problem(el, required));
        if (pressing.current) waiting.current.push(check);
        else check();
      },
      onInput(e: FormEvent<HTMLFormElement>) {
        const el = e.target;
        if (!isControl(el)) return;
        // Not while an input method (e.g. Japanese) is still composing the text
        if (!(e.nativeEvent as InputEvent).isComposing) filterTyped(el);
        if (!checkable(el)) return;
        const message = problem(el, required);
        // While typing: errors already shown follow the value; new ones wait until the field is left
        if (message === null || el.name in shown) show(el.name, message);
      },
      onSubmit(e: FormEvent<HTMLFormElement>) {
        const invalid: [Control, string][] = [];
        for (const el of Array.from(e.currentTarget.elements)) {
          if (!isControl(el) || !checkable(el)) continue;
          const message = problem(el, required);
          if (message) invalid.push([el, message]);
        }
        if (invalid.length === 0) return;
        e.preventDefault();
        setShown((s) => ({ ...s, ...Object.fromEntries(invalid.map(([el, m]) => [el.name, m])) }));
        invalid[0][0].focus();
      },
    },
  };
}
