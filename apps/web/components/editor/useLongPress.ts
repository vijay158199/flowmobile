"use client";

import { useCallback, useRef } from "react";

const HOLD_MS = 500;
const MOVE_TOLERANCE = 10;

/**
 * Long-press for touch screens. Android fires `contextmenu` on long-press but iOS doesn't, so this
 * detects it from pointer events. A second finger (pinch) or moving more than a few pixels cancels.
 * Use the capture-phase handlers so the canvas' own gesture handling can't swallow the events.
 */
export function useLongPress(onLongPress: (target: Element, x: number, y: number) => void) {
  const state = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const firedAt = useRef(0);

  const cancel = useCallback(() => {
    if (state.current) clearTimeout(state.current.timer);
    state.current = null;
  }, []);

  const onPointerDownCapture = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (state.current) return cancel(); // second finger: it's a pinch
      const target = e.target as Element;
      const { clientX: x, clientY: y } = e;
      state.current = {
        x,
        y,
        timer: setTimeout(() => {
          state.current = null;
          firedAt.current = Date.now();
          onLongPress(target, x, y);
        }, HOLD_MS),
      };
    },
    [cancel, onLongPress],
  );

  const onPointerMoveCapture = useCallback(
    (e: React.PointerEvent) => {
      const s = state.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel();
    },
    [cancel],
  );

  return {
    handlers: {
      onPointerDownCapture,
      onPointerMoveCapture,
      onPointerUpCapture: cancel,
      onPointerCancelCapture: cancel,
    },
    /** True right after a long-press fired, so the browser's own contextmenu event can be ignored. */
    justFired: () => Date.now() - firedAt.current < 1000,
    cancel,
  };
}
