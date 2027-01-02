import { spacing } from "@baito/tokens";
import { useEffect, useRef } from "react";
import { Keyboard, Platform, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";

/**
 * Keeps the field being filled in above the keyboard. iOS does it for fields of one line, but leaves a field of several
 * lines behind the keyboard, and stops a field of one line right at its edge. Android does nothing by itself, because the
 * app draws behind the system's bars and its window keeps its size.
 */
export function useFieldAboveKeyboard(topInset: number) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);

  function reveal() {
    const keyboard = Keyboard.metrics();
    if (Platform.OS === "web" || !keyboard) return;
    TextInput.State.currentlyFocusedInput()?.measureInWindow((_x, y, _width, height) => {
      const hidden = y + height + spacing.lg - keyboard.screenY;
      if (hidden <= 0) return;
      // A field higher than the free space shows its beginning
      const most = Math.max(y - topInset - spacing.lg, 0);
      scrollRef.current?.scrollTo({ y: offset.current + Math.min(hidden, most), animated: true });
    });
  }

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidShow", reveal);
    return () => subscription.remove();
  });

  return {
    offset,
    ref: scrollRef,
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
    // A field of several lines grows while it is filled in
    onContentSizeChange: reveal,
    // The next field, while the keyboard stays open
    onFocus: () => requestAnimationFrame(reveal),
  };
}
