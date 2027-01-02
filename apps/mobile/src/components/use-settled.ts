import { useEffect, useState } from "react";

/** Long enough to finish a word, short enough to feel immediate */
export const typingPauseMs = 350;

/** The value once it has not changed for a while, for a search that follows the typing */
export function useSettled<Value>(value: Value, delayMs: number): Value {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
