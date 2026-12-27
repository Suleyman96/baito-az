"use client";

import { useEffect, type RefObject } from "react";

/**
 * A phone's keyboard lies over the page instead of making it smaller. This keeps a full-screen element in the part that
 * is still seen, through --chat-top and --chat-height, so that the text field stays above the keyboard.
 */
export function useScreenAboveKeyboard(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport;
    const element = ref.current;
    if (!view || !element) return;
    const fit = () => {
      // Zoomed in with two fingers: that is no keyboard
      if (view.scale > 1.01) return;
      element.style.setProperty("--chat-top", `${view.offsetTop}px`);
      element.style.setProperty("--chat-height", `${view.height}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [ref]);
}
