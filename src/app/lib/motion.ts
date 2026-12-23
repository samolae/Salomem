/*
 * How the site moves. One curve for things that arrive, and three springs:
 * use these, so a menu, a window and a picture feel like the same hand.
 *   snap    interface: menus, windows, indicators. Soft, hardly a bounce.
 *   lively  the call buttons, which lean and overshoot a little on purpose.
 *   calm    big pictures changing size.
 * Pictures under the pointer all use the class "zoom" (styles/index.css).
 */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const SPRING = {
  snap: { type: 'spring', stiffness: 270, damping: 27, mass: 0.9 },
  lively: { type: 'spring', stiffness: 420, damping: 18, mass: 0.9 },
  calm: { type: 'spring', stiffness: 160, damping: 22 },
} as const;
