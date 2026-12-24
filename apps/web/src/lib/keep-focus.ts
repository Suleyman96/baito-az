import { announce } from "./announce";

// Keeps the keyboard's place when an action takes the focused element away: a button that is disabled while its form is
// sent, a form that is replaced by its answer, a removed list item. The browser then moves the focus to the top of the
// page without a word, so people who use a keyboard or a screen reader neither hear the answer nor know where they are.

/** How long after the answer the page may still change under the focus (the refreshed page can come after it) */
const WATCH_MS = 6000;
/** The search for the answer does not go beyond the nearest of these */
const BOUNDARY = "li, section, article, aside, dialog, main";
/**
 * What an action's answer looks like. data-result: a status that is always there and says how things stand now.
 * data-field-status: what a field says about itself, such as the chosen place, which answers nothing
 */
const ANSWERS = ['[aria-invalid="true"]', '[role="alert"], [role="status"]:not([data-field-status])', "[data-result]"];
const HEADINGS = "h1, h2, h3";
const CONTROLS = "a[href], button, input, select, textarea, summary";

const usable = (el: Element) => el.getClientRects().length > 0 && !el.matches(":disabled, [aria-hidden='true']");
const first = (within: Element, selector: string, fits: (el: Element) => boolean = () => true) =>
  [...within.querySelectorAll<HTMLElement>(selector)].find((el) => usable(el) && fits(el));

const isLost = () => !document.activeElement || document.activeElement === document.body;

/** The answer to the action in the part of the page around `start` */
function findAnswer(start: Element): HTMLElement | undefined {
  for (let el: Element | null = start; el && el !== document.body; el = el.parentElement) {
    for (const selector of ANSWERS) {
      const answer = first(el, selector, (found) => found.matches(CONTROLS) || !!found.textContent?.trim());
      if (answer) return answer;
    }
    if (el.matches(BOUNDARY)) return undefined;
  }
}

const startOf = (el: HTMLElement) => first(el, HEADINGS) ?? first(el, CONTROLS) ?? el;

function focusOn(el: HTMLElement) {
  if (!el.matches(CONTROLS) && !el.hasAttribute("tabindex")) {
    // Focusable only for now, so that a click on it later does not take the focus
    el.tabIndex = -1;
    el.addEventListener("blur", () => el.removeAttribute("tabindex"), { once: true });
  }
  el.focus();
}

type Place = { el: HTMLElement; index: number };

/** Where the focused element was: itself and everything around it, from the inside out */
function placeOf(el: Element | null): Place[] {
  const place: Place[] = [];
  for (; el instanceof HTMLElement && el !== document.body; el = el.parentElement) {
    place.push({ el, index: el.parentElement ? [...el.parentElement.children].indexOf(el) : 0 });
  }
  return place;
}

/** The best replacement for a focused element that is gone; undefined when nothing around it is left either */
function findReplacement(place: Place[]): HTMLElement | undefined {
  const left = place.findIndex(({ el }) => el.isConnected && el.getClientRects().length > 0);
  if (left === -1) return undefined;
  const { el } = place[left];
  const gone = place[left - 1];
  // An item left its list: the one that took its place
  if (gone?.el.matches("li") && el.children.length > 0) {
    return startOf(el.children[Math.min(gone.index, el.children.length - 1)] as HTMLElement);
  }
  const answer = findAnswer(el);
  if (answer) return answer;
  if (left === 0 && usable(el)) return el;
  return startOf(el.closest<HTMLElement>(BOUNDARY) ?? el);
}

const messageIn = (el: Element) => first(el, ANSWERS[1])?.textContent?.trim();

let keeping = 0;
/** Whether an action is being sent or was just answered. Whoever finds the focus lost then leaves it to that action */
export const isKeepingFocus = () => keeping > 0;

/** Call it when an action starts, while its button still has the focus. */
export function keepFocus() {
  let place = placeOf(document.activeElement);
  const address = location.pathname;
  const form = place.find(({ el }) => el.matches("form"))?.el;
  const messageBefore = form && messageIn(form);
  // Someone who presses elsewhere meanwhile has chosen their own place
  let left = false;
  const leave = () => (left = true);
  document.addEventListener("pointerdown", leave, true);
  const stop = () => {
    document.removeEventListener("pointerdown", leave, true);
    keeping--;
  };
  keeping++;

  return {
    /** The form shows its answer now. An error is brought to someone who is still in the form, wherever in it they are. */
    answered() {
      if (left || !form) return;
      // The form itself may be a new one, in the same place
      const now = form.isConnected ? form : place.find(({ el }) => el.isConnected)?.el;
      if (!now) return;
      const invalid = first(now, ANSWERS[0]);
      // The same message as before is no change, and would not be spoken again
      const message = messageIn(now);
      if (message && message === messageBefore && (invalid || !isLost())) announce(message);
      if (invalid && now.contains(document.activeElement)) focusOn(invalid);
    },
    /** The action is over: from now on, a focus that gets lost is put back */
    done() {
      if (place.length === 0) return stop();
      const until = Date.now() + WATCH_MS;
      const timer = setInterval(() => {
        // Another page has its own start, which is announced
        if (left || Date.now() > until || location.pathname !== address) {
          clearInterval(timer);
          return stop();
        }
        if (!isLost()) {
          if (document.activeElement !== place[0].el) place = placeOf(document.activeElement);
          return;
        }
        const from = place[0].el;
        // Still being sent
        if (from.isConnected && from.matches(":disabled")) return;
        const next = findReplacement(place);
        if (next) focusOn(next);
      }, 50);
    },
  };
}
