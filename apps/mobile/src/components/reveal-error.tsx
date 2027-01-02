import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Dimensions, type ScrollViewInstance, type View } from "react-native";

type Shown = ComponentRef<typeof View>;

type Errors = { shown: Set<Shown>; reveal: () => void };
/** Filled by the page that scrolls; without one nothing happens */
const ErrorsContext = createContext<Errors | null>(null);
export const ErrorsProvider = ErrorsContext.Provider;

/** Room above the message for the field it belongs to and its label */
const ROOM = 180;

/** Scrolls a long page to the first field with a problem, unless that is in sight already */
export function useErrors(scrollRef: RefObject<ScrollViewInstance | null>, offset: RefObject<number>, topInset: number) {
  const [shown] = useState(() => new Set<Shown>());

  async function reveal() {
    // The messages are drawn first
    await new Promise(requestAnimationFrame);
    const places = [...shown].map((view) => new Promise<number>((resolve) => view.measureInWindow((_x, y) => resolve(y))));
    const first = Math.min(...(await Promise.all(places)));
    const inSight = first > topInset + ROOM && first < Dimensions.get("window").height - ROOM;
    if (!Number.isFinite(first) || inSight) return;
    scrollRef.current?.scrollTo({ y: Math.max(offset.current + first - topInset - ROOM, 0), animated: true });
  }

  return { shown, reveal };
}

/** For the message under a field */
export function useShownError() {
  const errors = useContext(ErrorsContext);
  const shown = errors?.shown;
  const ref = useRef<Shown>(null);
  useEffect(() => {
    const view = ref.current;
    if (!shown || !view) return;
    shown.add(view);
    return () => void shown.delete(view);
  }, [shown]);
  return ref;
}

/** For a form that was not sent */
export const useRevealError = () => useContext(ErrorsContext)?.reveal;
