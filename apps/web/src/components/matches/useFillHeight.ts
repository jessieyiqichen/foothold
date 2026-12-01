"use client";

import { useEffect, useState, type RefObject } from "react";

/** Below this the split view would be too short to use; the page then scrolls instead. */
const MIN_HEIGHT = 420;
/** Room left under the split view, so its bottom edge shows. */
const BOTTOM_GAP = 16;

/** The height that makes the element end at the bottom of the window, measured from where it starts on the page
 *  (user, 2026-11-30: the page and the role pane scrolling together were hard to use). Recomputed when the window or
 *  anything above it changes size (filters wrapping, a banner). Its own height never moves its top, so this settles. */
export function useFillHeight(ref: RefObject<HTMLElement | null>, active: boolean): number | null {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(MIN_HEIGHT, Math.round(window.innerHeight - top - BOTTOM_GAP)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, active]);
  return height;
}
