import { useEffect, useRef, type RefObject } from 'react';

/**
 * A sheet that is pulled down with a finger closes, as in any phone app; let go
 * too early, it springs back. `handle` is the part to pull it by, when the rest
 * of the sheet belongs to something else (the calendar).
 *
 * It moves by `translate`, so the opening and closing of the sheet itself
 * (transform, motion/react) are left alone.
 */
export function usePullDown(sheet: RefObject<HTMLElement | null>, close: () => void, on = true, handle: RefObject<HTMLElement | null> = sheet) {
  const done = useRef(close); done.current = close;
  useEffect(() => {
    const el = sheet.current, grip = handle.current;
    if (!on || !el || !grip) return;
    let id = -1, x = 0, y = 0, dy = 0, pulling = false, lastY = 0, lastT = 0, speed = 0;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || id !== -1) return;
      id = e.pointerId; x = e.clientX; y = lastY = e.clientY; lastT = e.timeStamp; dy = speed = 0; pulling = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      dy = e.clientY - y;
      if (!pulling) {
        if (Math.hypot(dy, e.clientX - x) < 8) return;
        if (dy < Math.abs(e.clientX - x)) { id = -1; return; } // sideways or up: not for us
        pulling = true; el.style.transition = 'none';
      }
      speed = speed * 0.5 + ((e.clientY - lastY) / Math.max(1, e.timeStamp - lastT)) * 0.5;
      lastY = e.clientY; lastT = e.timeStamp;
      el.style.translate = `0 ${(dy > 0 ? dy : dy * 0.15).toFixed(1)}px`;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!pulling) return;
      pulling = false;
      // the tap that ends a pull is not a tap on what lies under the finger
      const eat = (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); };
      window.addEventListener('click', eat, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 80);
      if (e.type === 'pointerup' && (dy > Math.min(110, el.offsetHeight * 0.3) || (dy > 20 && speed > 0.45))) done.current();
      el.style.transition = 'translate 0.32s cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.translate = '0 0';
    };
    grip.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      grip.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [on, sheet, handle]);
}
