/*
 * Scrolling with some weight to it.
 *
 * 1. The glide. On a computer the wheel no longer moves the page in steps: it
 *    says where the page should be, and the page glides there. Only the wheel
 *    is taken over. Keys, the scrollbar, a finger, a link to a section, the way
 *    back to the top on a new page: all of them move the page as always, and
 *    the glide lets go the moment one of them does.
 * 2. The feel. One smoothed number, the speed of the page in px per frame,
 *    that the things on it can answer to: columns that trail behind, the ring
 *    of logos, the badge on its strap.
 * 3. The roll. Tiles come up over the lower edge of the screen as if they were
 *    unrolled from a drum, and roll away over the upper one. How far a tile is
 *    turned depends only on where it stands, so it goes back as it came.
 *
 * Why the tiles are turned from here and not with CSS scroll timelines: Chrome
 * paints what sits under such an animation at a lower resolution, so on a
 * sharp screen the captions stayed soft even when a tile lay still. Here a
 * tile that lies flat carries no turn at all.
 *
 * With reduced motion none of it runs. The first section, which waits under
 * the page the way the last one does, and the text that takes its ink are
 * plain CSS (styles/scroll.css).
 */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const doc = () => document.documentElement;

let users = 0; // page frames that asked for it (softScroll below)
let trails = false; // a mouse or a trackpad: the wheel glides and the columns trail

/* ---------- the speed of the page, and who feels it ---------- */

/** gets the speed (px per 1/60 s, down is positive) and the time step; says whether it is still moving itself */
type Feel = (v: number, dt: number) => boolean | void;
const feels = new Set<Feel>();
let v = 0, last = 0, raf = 0, prev = 0, idle = 0;

export const scrollSpeed = () => v;
export function onScrollFeel(f: Feel) {
  feels.add(f);
  return () => { feels.delete(f); };
}

/* ---------- the glide ---------- */

let gliding = false, at = 0, to = 0, put = 0, tau = 0.1;

const frame = (now: number) => {
  raf = 0;
  const dt = prev ? clamp((now - prev) / 1000, 0.001, 0.05) : 1 / 60;
  prev = now;
  if (gliding) {
    if (Math.abs(window.scrollY - put) > 2) gliding = false; // something else moved the page: it wins
    else {
      at += (to - at) * (1 - Math.exp(-dt / tau));
      if (Math.abs(to - at) < 0.4) { at = to; gliding = false; }
      window.scrollTo({ top: at, left: window.scrollX, behavior: 'instant' });
      put = window.scrollY;
    }
  }
  const y = window.scrollY, raw = (y - last) / (dt * 60);
  last = y;
  // a jump (a new page, the End key without smooth scrolling) is not a speed
  if (Math.abs(raw) < window.innerHeight * 0.6) v += (raw - v) * (1 - Math.exp(-dt / 0.055));
  if (Math.abs(v) < 0.03 && Math.abs(raw) < 0.01) v = 0;
  let busy = gliding || v !== 0;
  if (trails && trail(v, dt)) busy = true;
  turn();
  feels.forEach((f) => { if (f(v, dt)) busy = true; });
  idle = busy ? 0 : idle + 1;
  if (idle < 3) wake(); else prev = 0;
};
const wake = () => { if (users && !raf) raf = requestAnimationFrame(frame); };

let holds = 0;
/**
 * Keeps the page still while a window is open over it, and where it is: the
 * lock sits on the root. On the body it folded the page to one screen, and
 * whoever opened a picture or the booking window halfway down found the page
 * at its top again.
 */
export function holdPage() {
  const s = doc().style;
  if (!holds++) { s.overflow = 'hidden'; s.scrollbarGutter = 'stable'; }
  return () => { if (!--holds) { s.overflow = ''; s.scrollbarGutter = ''; } };
}

// is the pointer over something that scrolls by itself? Asked once per place, not for every one of the wheel's many events
let asked: EventTarget | null = null, askedAt = 0, answer = false;
const inside = (e: WheelEvent) => {
  if (e.target === asked && e.timeStamp - askedAt < 400) { askedAt = e.timeStamp; return answer; }
  asked = e.target; askedAt = e.timeStamp; answer = false;
  for (let el = e.target as Element | null; el && el !== document.body && el !== doc(); el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    if (/auto|scroll/.test(getComputedStyle(el).overflowY)) { answer = true; break; }
  }
  return answer;
};

const onWheel = (e: WheelEvent) => {
  // zooming, sideways gestures and anything already handled are left alone
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
  if (holds || inside(e)) { gliding = false; return; }
  const d = e.deltaY * (e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? window.innerHeight : 1);
  if (!gliding) at = to = put = window.scrollY;
  const end = doc().scrollHeight - window.innerHeight;
  // at the very top and bottom the browser keeps its own give
  if ((d < 0 && to <= 0) || (d > 0 && to >= end - 1)) { if (gliding) e.preventDefault(); return; }
  e.preventDefault();
  to = clamp(to + d, 0, end);
  // a wheel that clicks from step to step needs more smoothing than a trackpad, which is smooth already
  tau += ((e.deltaMode !== 0 || Math.abs(d) >= 80 ? 0.17 : 0.1) - tau) * 0.3;
  gliding = true;
  wake();
};
const KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Tab']);
const onKey = (e: KeyboardEvent) => { if (KEYS.has(e.key)) gliding = false; };

/* ---------- columns that trail behind ---------- */

/*
 * The page is a soft sheet and not a board: when it moves, its left side goes
 * first and the rest follows a little later, the further right the later, and
 * all of it comes to rest with a small swing. Three springs, from left to
 * right; a tile hangs between the two next to it.
 */
const COLS = [
  { gain: 0.45, max: 14, k: 150, c: 17, x: 0, s: 0 },
  { gain: 1.1, max: 30, k: 118, c: 14, x: 0, s: 0 },
  { gain: 1.75, max: 46, k: 92, c: 12, x: 0, s: 0 },
];
const trail = (speed: number, dt: number) => {
  let busy = false;
  for (const c of COLS) {
    const want = clamp(speed * c.gain, -c.max, c.max);
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      c.s += ((want - c.x) * c.k - c.s * c.c) * h;
      c.x += c.s * h;
    }
    if (Math.abs(c.x) < 0.05 && Math.abs(c.s) < 1 && !want) { c.x = 0; c.s = 0; } else busy = true;
  }
  return busy;
};
/** how far behind the page a tile is now; at: its middle, 0 at the left edge of the page and 1 at the right */
const lag = (at: number) => {
  const c = clamp(at * 3 - 0.5, 0, 2), i = Math.min(1, Math.floor(c));
  return COLS[i].x + (COLS[i + 1].x - COLS[i].x) * (c - i);
};

/* ---------- the roll ---------- */

const DEEP = 1400; // px from the eye to the page
const BACK = 300; // px the far edge of a rolled tile goes back: a tall block turns less than a small tile
const IN = 0.7; // of the screen: how far a tile has come up when it lies flat
const OUT = 0.42; // of the screen: how close to the top its lower edge is when it starts to roll away

/** first: it stood on the first screen from the start, so it was never rolled in */
type Tile = { el: HTMLElement; first: boolean; near: boolean; pose: string; fade: string; shift: number };
const tiles = new Map<HTMLElement, Tile>();

/** where it stands on the page when nothing moves it */
const place = (el: HTMLElement) => {
  let x = 0, y = 0;
  for (let p: HTMLElement | null = el; p; p = p.offsetParent as HTMLElement | null) { x += p.offsetLeft; y += p.offsetTop; }
  return { x, top: y, w: el.offsetWidth, h: el.offsetHeight };
};
const rest = (t: Tile) => {
  t.near = false; t.pose = t.fade = ''; t.shift = 0;
  for (const k of ['transform', 'transform-origin', 'opacity', 'translate', 'will-change']) t.el.style.removeProperty(k);
};
/** the bend: most of it goes in the first half of the way, the last bit softly */
const ease = (t: number) => 1 - (1 - t) ** 2.4 * (1 + 0.9 * t);

const turn = () => {
  if (!tiles.size) return;
  // the page's own window: unlike innerHeight it does not change while a phone's address bar comes and goes
  const H = doc().clientHeight, W = doc().clientWidth, y = window.scrollY, end = doc().scrollHeight - H;
  // first everything is read, then everything is written: one layout a frame at most
  const all = Array.from(tiles.values(), (t) => ({ t, ...place(t.el) }));
  for (const { t, x, top, w, h } of all) {
    const from = top - y; // where its upper edge is on the screen
    if (from > H * 1.3 || from + h < H * -0.3 || !h) { if (t.near) rest(t); continue; }
    const st = t.el.style;
    if (!t.near) { t.near = true; if (trails) st.willChange = 'transform'; }

    const full = clamp((Math.asin(Math.min(1, BACK / h)) * 180) / Math.PI, 4, 38);
    // at the end of a short page there may be less way to go than usual: it still lies flat when the page ends
    const way = clamp(H - (top - end), H * 0.1, H * IN);
    const p = t.first ? 1 : clamp((H - from) / way, 0, 1);
    const q = clamp((H * OUT - (from + h)) / (H * OUT), 0, 1);
    const deg = q > 0 ? full * 0.85 * q * q * (0.55 + 0.45 * q) : full * (1 - ease(p));
    // the hinge is made with the two translations around the turn: the upper edge on the way in, the lower one on the way out
    const pose = deg < 0.04 ? '' : q > 0
      ? `perspective(${DEEP}px) translateY(50%) rotateX(${deg.toFixed(2)}deg) translateY(-50%)`
      : `perspective(${DEEP}px) translateY(-50%) rotateX(${(-deg).toFixed(2)}deg) translateY(50%)`;
    if (pose !== t.pose) {
      t.pose = pose; st.transform = pose;
      // every tile looks at the same vanishing point, the middle of the page, so a whole row bends as one sheet
      st.transformOrigin = pose && `${Math.round(W / 2 - x)}px 50%`;
    }
    const fade = p < 0.3 ? ease(p / 0.3).toFixed(3) : '';
    if (fade !== t.fade) { t.fade = fade; st.opacity = fade; }
    const shift = trails ? lag(w > W * 0.6 ? 0 : (x + w / 2) / W) : 0;
    if (shift !== t.shift) { t.shift = shift; st.translate = shift ? `0 ${shift.toFixed(2)}px` : ''; }
  }
};

let sizes: ResizeObserver | null = null;
let soon = false;
/**
 * Gives a tile the roll and its place among the trailing columns; returns the
 * way to take it back. Only with a mouse or a trackpad: under a finger the
 * page moves by itself, ahead of any script, and tiles that turned a moment
 * later and lay flat only two thirds up the screen made it feel slow.
 */
export function roll(el: HTMLElement) {
  if (calm() || !mouse()) return;
  tiles.set(el, { el, first: place(el).top < window.innerHeight * 0.95, near: false, pose: '', fade: '', shift: 0 });
  sizes?.observe(el);
  // all tiles of a new page at once, before it is first painted
  if (!soon) { soon = true; queueMicrotask(() => { soon = false; turn(); }); }
  return () => {
    const t = tiles.get(el);
    if (t) rest(t);
    tiles.delete(el);
    sizes?.unobserve(el);
  };
}

/* ---------- on and off ---------- */

/** once per page frame; returns the way to switch it off */
export function softScroll() {
  if (calm()) return;
  if (!users++) {
    last = window.scrollY; v = 0;
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    // pictures and the other language move the tiles about without any scrolling
    sizes = new ResizeObserver(wake);
    sizes.observe(document.body);
    tiles.forEach((t) => sizes!.observe(t.el));
    // a finger already has its own soft scrolling, and does not wait for a script
    trails = mouse();
    if (trails) {
      window.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKey);
    }
    wake();
  }
  return () => {
    if (--users) return;
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', wake);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKey);
    sizes?.disconnect(); sizes = null;
    cancelAnimationFrame(raf); raf = 0; prev = 0; gliding = false; v = 0; trails = false;
    COLS.forEach((c) => { c.x = c.s = 0; });
  };
}
