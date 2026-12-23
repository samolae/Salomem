import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useI18n } from './i18n';
import { WA_URL, WhatsAppGlyph } from './flourish';

/*
 * A tab that grows out of the right edge of the screen like a drop of ink and
 * opens WhatsApp. It can be dragged up and down, away from whatever it covers,
 * and stays where it was left, also on the next page and the next visit.
 *
 * The body follows the pointer exactly; its root on the edge follows the body
 * on a spring, so the drop is drawn out behind the movement and swings back
 * when it stops. The small arcs beside it say that it moves, and it can be
 * taken by them too; only a click on the body itself opens WhatsApp.
 *
 * It is black on the white page and white on the black contact section, and
 * changes over exactly along the edge between the two as the page lifts off.
 * On the dark case studies, and over any dark block of a page, it is white too.
 * Whatever else stands at that side of the screen and is marked data-edge (the
 * round sticker, the dots of a case study) it makes room for, and comes back after.
 *
 * On the home page it waits inside the edge until the first section, which has
 * its own WhatsApp button, has gone by; on a phone also on the contact page and
 * while the bar's contact menu is open, which both have one too. It draws back
 * into the edge and grows out of it again. On every other page it is there at once.
 *
 * On a phone it takes up a seventh of the width, and text runs under it. So it
 * is small while the page moves and grows back when the page rests, unless it
 * would then stand on something to read: there it stays small, and slips in
 * between the lines when they reach that far to the edge.
 */

type Size = { w: number; h: number; r: number; f: number; gap: number; icon: number };
/** width out of the edge, half its height, corner, flare at the root, distance of the arcs, icon */
const DESK: Size = { w: 56, h: 32, r: 23, f: 34, gap: 11, icon: 22 };
const PHONE: Size = { w: 58, h: 33, r: 24, f: 32, gap: 11, icon: 27 };
const SLIM = 24; // how far the small one stands out, on a phone: about the margin of the page
const SLIP = 56; // how far the small one may move off its place to clear a line of text
const GLYPH = 22; // the size the icon is drawn at; it is scaled from there
const ROUND = 0.56; // how far the curves reach toward their corners (0.55 is a circle)
const SLOP = 5; // px a press may wander and still be a click
const ROLL = 14; // the same for a finger, which rolls a little on the glass as it taps; and only up or down counts
const STEP = 28; // px for one press of an arrow key
const PLACE = 'samole-tab'; // where this visitor left it: 0 at the top of its range, 1 at the bottom
const START = 0.46;

let place: number | null = null; // the same, kept between pages
let arrived = false; // it grows out of the edge once, not on every page

function readPlace() {
  if (place != null) return place;
  try {
    const v = parseFloat(window.localStorage.getItem(PLACE) ?? '');
    if (v >= 0 && v <= 1) return (place = v);
  } catch { /* private mode: it starts in the middle */ }
  return (place = START);
}
function keepPlace(v: number) {
  place = v;
  try { window.localStorage.setItem(PLACE, v.toFixed(3)); } catch { /* not kept, and that is fine */ }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const p = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/**
 * The outline, measured from the edge of the screen (x = 0) and the middle of
 * the body (y = 0). `w` is how far it stands out now, `lag` how far its root
 * trails behind it (negative: the root is still above).
 */
function outline(z: Size, w: number, lag: number) {
  const e = clamp(w / z.w, 0, 1); // how much of it has come out
  const h = z.h * (0.4 + 0.6 * e), r = Math.min(z.r * e, h), f = z.f * e, g = z.gap;
  const room = z.f - g - 6, s = clamp(lag, -room, room);
  const up = z.f - s, dn = z.f + s; // the flare behind the movement is drawn out, the one in front is short
  const q = 1 - ROUND;
  const body =
    `M${p(2, -h - up)} L${p(0, -h - up)} C${p(0, -h - up * q)} ${p(-f * q, -h)} ${p(-f, -h)}` +
    ` L${p(-(w - r), -h)} C${p(-(w - r) - r * ROUND, -h)} ${p(-w, -h + r * q)} ${p(-w, -h + r)}` +
    ` L${p(-w, h - r)} C${p(-w, h - r * q)} ${p(-(w - r) - r * ROUND, h)} ${p(-(w - r), h)}` +
    ` L${p(-f, h)} C${p(-f * q, h)} ${p(0, h + dn * q)} ${p(0, h + dn)} L${p(2, h + dn)} Z`;
  const arc = (side: 1 | -1, len: number) =>
    `M${p(-f, side * (h + g))} C${p(-f + (f - g) * ROUND, side * (h + g))} ${p(-g, side * (h + len - (len - g) * ROUND))} ${p(-g, side * (h + len))}`;
  return { body, up: arc(-1, up), down: arc(1, dn) };
}

export function EdgeTab({ page }: { page: RefObject<HTMLElement | null> }) {
  const { tx, bare } = useI18n();
  const at = useRef(bare); at.current = bare;
  const turn = useRef<((settled: boolean) => void) | null>(null);
  const turnedAt = useRef(0);
  // drawn only in the browser: where it stands depends on the screen and on the visitor.
  // On every page after the first it is there from the start, so it does not blink as one page turns into the next
  const [on, setOn] = useState(arrived);
  useEffect(() => { setOn(true); }, []);
  const box = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const grips = useRef<(HTMLSpanElement | null)[]>([]);

  useLayoutEffect(() => {
    const el = box.current, a = link.current, w0 = el?.querySelector<SVGTextElement>('[data-word]');
    if (!on || !el || !a || !w0) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.matchMedia('(max-width: 639px)');
    const bodies = el.querySelectorAll<SVGPathElement>('[data-body]');
    const ups = el.querySelectorAll<SVGPathElement>('[data-up]');
    const downs = el.querySelectorAll<SVGPathElement>('[data-down]');
    const icons = el.querySelectorAll<SVGGElement>('[data-icon]');
    const words = el.querySelectorAll<SVGTextElement>('[data-word]');
    const sheet = el.querySelector<SVGRectElement>('[data-sheet]')!;

    let z = DESK, lo = 0, hi = 0, wide = 0; // sizes, its range, and its width with the word out
    let home = 0, goal = 0; // where it was left, and the nearest place to that which is free
    let y = 0, vy = 0, n = 0, vn = 0, w = 0, vw = 0; // the body, its root, how far it stands out
    let open = false, press = false, moved = false, pull = 0, away = false, slim = false, slip = 0;
    let gx = 0, gy = 0, from = 0, id = -1, held: Element = a;
    let raf = 0, prev = 0, edge = 1e6, shownSplit = false;

    const measure = () => {
      z = small.matches ? PHONE : DESK;
      const vh = document.documentElement.clientHeight;
      // clear of the menu at the top, and of the dock at the bottom of a phone
      lo = small.matches ? 92 : 128;
      hi = Math.max(lo + 40, vh - (small.matches ? 158 : 104));
      wide = z.w / 2 + z.icon / 2 + 9 + w0.getComputedTextLength() + 21;
      home = lo + (hi - lo) * readPlace();
    };

    /** the nearest free place to where it was left */
    const settle = () => {
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
      goal = clamp(home + slip, lo, hi);
      const taken: [number, number][] = [];
      document.querySelectorAll('[data-edge]').forEach((o) => {
        const r = o.getBoundingClientRect();
        if (r.width && r.height && r.right > vw - z.w - 8) taken.push([r.top - z.h - 12, r.bottom + z.h + 12]);
      });
      taken.sort((a, b) => a[0] - b[0]);
      for (let i = taken.length - 1; i > 0; i--) if (taken[i][0] < taken[i - 1][1]) { taken[i - 1][1] = Math.max(taken[i - 1][1], taken[i][1]); taken.splice(i, 1); }
      const hit = taken.find(([a, b]) => goal > a && goal < b);
      if (!hit) return;
      const above = hit[0] >= lo ? goal - hit[0] : Infinity, below = hit[1] <= vh - z.h - 14 ? hit[1] - goal : Infinity;
      if (above !== Infinity || below !== Infinity) goal = above <= below ? hit[0] : hit[1];
    };

    /** the page's lower edge, where the black contact section comes out from under it */
    const readEdge = () => { edge = page.current ? page.current.getBoundingClientRect().bottom : 1e6; };

    const draw = () => {
      el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      const o = outline(z, w, n - y);
      bodies.forEach((b) => b.setAttribute('d', o.body));
      ups.forEach((b) => b.setAttribute('d', o.up));
      downs.forEach((b) => b.setAttribute('d', o.down));
      // on a phone the icon grows and shrinks with the drop; elsewhere it comes in when the drop is nearly out
      const phone = z === PHONE, k = clamp(w / z.w, 0, 1);
      const out = phone ? clamp((k - 0.2) / 0.16, 0, 1) : clamp((k - 0.55) / 0.4, 0, 1);
      const size = phone ? 0.27 + 0.73 * k : 0.6 + 0.4 * out;
      const ix = phone && w < z.w ? -w / 2 : -z.w / 2 - (open ? 0 : clamp(w - z.w, -6, 14) * 0.5);
      icons.forEach((g) => { g.style.opacity = String(out); g.setAttribute('transform', `translate(${p(ix, 0)}) scale(${(size * z.icon / GLYPH).toFixed(3)})`); });
      const said = clamp((w - z.w - (wide - z.w) * 0.35) / ((wide - z.w) * 0.6 || 1), 0, 1);
      words.forEach((s) => { s.style.opacity = open ? said.toFixed(3) : '0'; s.setAttribute('x', (-z.w / 2 - z.icon / 2 - 9 + 10 * (1 - said)).toFixed(1)); });
      a.style.width = `${(slim && !press ? 38 : Math.max(z.w, w) + (phone ? 6 : 0)).toFixed(1)}px`; // a finger may also land just beside it
      // over the line between the page and the contact section: black above it, white below
      const split = edge < y + z.h + z.f + 30;
      if (split) sheet.setAttribute('y', (edge - y - 4000).toFixed(2));
      if (split !== shownSplit) { shownSplit = split; el.toggleAttribute('data-split', split); }
    };

    /** what it stands on: white ink on a dark page or block. A picture says nothing, there it stays as it was */
    const tone = () => {
      if (!page.current || goal > edge) return;
      const vw = document.documentElement.clientWidth;
      for (const q of document.elementsFromPoint(vw - 12, goal)) {
        if (el.contains(q)) continue;
        if (!page.current.contains(q) && q !== page.current) { if (q.contains(page.current)) return; continue; }
        if (/^(img|video|canvas|picture|svg|path)$/i.test(q.tagName)) return;
        const cs = getComputedStyle(q), c = cs.backgroundColor.match(/[\d.]+/g)?.map(Number);
        if (cs.backgroundImage.includes('url(')) return;
        const g = cs.backgroundImage.includes('gradient(') ? cs.backgroundImage.match(/rgba?\(([^)]+)\)/)?.[1].split(/[ ,/]+/).map(Number) : null;
        const v = g && (g[3] ?? 1) > 0.5 ? g : c && (c[3] ?? 1) > 0.5 ? c : null;
        if (!v) continue;
        el.toggleAttribute('data-light', (v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11) < 96);
        return;
      }
    };

    const still = () => Math.abs(goal - y) + Math.abs(n - y) + Math.abs(target() - w) < 0.15 && Math.abs(vy) + Math.abs(vn) + Math.abs(vw) < 3;
    const target = () => (away ? 0 : slim && !press ? SLIM : (open && !moved ? wide : z.w + pull) - (press && !moved ? 4 : 0));
    /** the first section of the home page is still on screen */
    const first = () => (at.current === '/' && window.scrollY < window.innerHeight * 0.8) || (at.current === '/contact' && small.matches);
    let menu = false; // the contact menu of the bar is open: it has WhatsApp too, so the tab draws back into the edge
    const hide = (v: boolean, quietly = false) => {
      if (v === away) return;
      away = v;
      // out of reach of the pointer and the keyboard while it is in
      a.style.pointerEvents = v ? 'none' : '';
      a.tabIndex = v ? -1 : 0;
      if (v) { open = false; el.toggleAttribute('data-open', false); }
      el.toggleAttribute('data-away', v);
      if (!v && !quietly) nudge();
      wake();
    };
    /** as it comes out it rocks once along the edge, both arcs showing: this is something that can be moved */
    let hint = 0;
    const nudge = () => {
      if (reduce) return;
      vy = 620;
      el.toggleAttribute('data-hint', true);
      clearTimeout(hint);
      hint = window.setTimeout(() => el.toggleAttribute('data-hint', false), 1300);
    };

    /** the lines of text and the fields at the edge, from `a` to `b` down the screen: [right end, top, bottom] */
    const texts = (a: number, b: number) => {
      const vw = document.documentElement.clientWidth, met = new Set<Element>(), out: [number, number, number][] = [];
      const add = (r: DOMRect) => { if (r.width > 1 && r.right > vw - z.w && r.left < vw) out.push([r.right, r.top, r.bottom]); };
      for (let yy = a; yy <= b; yy += 10) for (const x of [vw - z.w + 2, vw - 38, vw - 20, vw - 9]) {
        // more than the topmost: on a card the link lies over the words
        document.elementsFromPoint(x, yy).filter((o) => !el.contains(o)).slice(0, 4).forEach((o) => met.add(o));
      }
      for (const q of met) {
        if (q.matches('input, textarea, select')) { add(q.getBoundingClientRect()); continue; }
        for (const c of q.childNodes) {
          if (c.nodeType !== Node.TEXT_NODE || !c.textContent?.trim()) continue;
          const g = document.createRange(); g.selectNodeContents(c);
          for (const r of g.getClientRects()) add(r);
        }
      }
      return out;
    };
    const setSlim = (v: boolean) => {
      if (v === slim) return;
      slim = v; el.toggleAttribute('data-slim', v);
      wake();
    };
    /**
     * The page rests: back to its size, if there is room for it. If not it stays
     * small, and slips a little up or down when even so it would stand on a line.
     */
    const rested = () => {
      restY = window.scrollY;
      if (press) return;
      slip = 0; settle();
      if (!small.matches || away) { setSlim(false); return wake(); }
      const vw = document.documentElement.clientWidth, tall = z.h + z.f * 0.5, low = 26;
      const all = texts(goal - SLIP - low, goal + SLIP + low);
      const free = (at: number, wd: number, half: number) => !all.some(([end, t, b]) => end > vw - wd && b > at - half && t < at + half);
      if (free(goal, z.w, tall)) setSlim(false);
      else {
        setSlim(true);
        for (let d = 0; d <= SLIP; d += 4) {
          const at = [goal - d, goal + d].find((v) => v >= lo && v <= hi && free(v, SLIM, low));
          if (at != null) { slip = at - goal; break; }
        }
        settle();
      }
      tone();
      wake();
    };
    let restY = window.scrollY;

    const frame = (now: number) => {
      raf = 0;
      let dt = prev ? Math.min(0.04, (now - prev) / 1000) : 0.016;
      prev = now;
      if (reduce) { if (!press || !moved) y = goal; n = y; w = target(); vy = vn = vw = 0; draw(); prev = 0; return; }
      // small fixed steps, so the springs behave the same on every screen
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        if (!(press && moved)) { vy += ((goal - y) * 300 - vy * 27) * h; y += vy * h; }
        vn += ((y - n) * 230 - vn * 15) * h; n += vn * h; // the root: loose, it swings past once
        vw += (z === PHONE ? (target() - w) * 240 - vw * 25 : (target() - w) * 340 - vw * 24) * h; w += vw * h;
      }
      if (w < 0) { w = 0; vw = 0; }
      draw();
      if (!still() || (press && moved)) wake(); else { if (!(press && moved)) { y = goal; n = y; w = target(); vy = vn = vw = 0; draw(); } prev = 0; }
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

    const setOpenTo = (v: boolean) => { open = v; el.toggleAttribute('data-open', v); wake(); };

    // ---- press, drag, let go ----
    let lastY = 0, lastT = 0, speed = 0;
    let late = 0;
    const clicked = () => clearTimeout(late);
    const down = (e: PointerEvent) => {
      if (e.button) return;
      clearTimeout(late);
      press = true; moved = false; id = e.pointerId; held = e.currentTarget as Element; gx = e.clientX; gy = e.clientY; from = y; pull = 0;
      lastY = e.clientY; lastT = e.timeStamp; speed = 0;
      wake();
    };
    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== id) return;
      const dx = e.clientX - gx, dy = e.clientY - gy;
      if (!moved) {
        if (e.pointerType === 'mouse' ? Math.hypot(dx, dy) < SLOP : Math.abs(dy) < ROLL) return;
        moved = true; from = y; gy = e.clientY; slip = 0;
        try { held.setPointerCapture(id); } catch { /* the pointer is already gone */ }
        el.toggleAttribute('data-drag', true);
        document.documentElement.style.cursor = 'grabbing';
        return wake();
      }
      const t = Math.max(1, e.timeStamp - lastT);
      speed = speed * 0.6 + ((e.clientY - lastY) / t) * 400; // px a second, smoothed
      lastY = e.clientY; lastT = e.timeStamp;
      const to = from + (e.clientY - gy);
      y = to < lo ? lo + (to - lo) * 0.25 : to > hi ? hi + (to - hi) * 0.25 : to; // past the ends it only gives a little
      vy = 0;
      pull = clamp(-dx * 0.3, -6, 14); // drawn out toward the pointer, but it does not come off
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== id) return;
      press = false; pull = 0;
      if (moved) {
        // a drag is not a click: neither the link nor the click counter may see it
        const swallow = (c: MouseEvent) => { c.preventDefault(); c.stopImmediatePropagation(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60);
        vy = e.timeStamp - lastT < 80 ? speed : 0;
        home = clamp(y + clamp(vy * 0.05, -28, 28), lo, hi); // it glides on a little, and stays about where it was let go
        keepPlace((home - lo) / (hi - lo));
        settle(); tone();
        window.setTimeout(rested, 500);
        moved = false;
        el.toggleAttribute('data-drag', false);
        document.documentElement.style.cursor = '';
        if (e.pointerType !== 'mouse') setOpenTo(false);
      } else if (e.type === 'pointerup' && e.pointerType !== 'mouse' && held === a) {
        // a tap that rolled too far for the browser to call it one still opens the chat
        late = window.setTimeout(() => a.click(), 120);
      }
      wake();
    };
    const lost = () => { if (!press) return; press = false; pull = 0; if (moved) { moved = false; home = clamp(y, lo, hi); keepPlace((home - lo) / (hi - lo)); settle(); } el.toggleAttribute('data-drag', false); document.documentElement.style.cursor = ''; wake(); };
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse') setOpenTo(true); };
    const out = () => setOpenTo(false);
    const focus = () => { if (a.matches(':focus-visible')) setOpenTo(true); };
    const key = (e: KeyboardEvent) => {
      const d = e.key === 'ArrowUp' ? -STEP : e.key === 'ArrowDown' ? STEP : 0;
      if (!d) return;
      e.preventDefault();
      const was = goal;
      // a place that is taken is stepped over
      for (let k = 0; k < 40 && (goal - was) * d <= 0 && home + d >= lo - STEP && home + d <= hi + STEP; k++) { home = clamp(home + d, lo, hi); settle(); if (home === lo || home === hi) break; }
      keepPlace((home - lo) / (hi - lo));
      setOpenTo(true);
    };

    // ---- the screen around it ----
    let tick = 0, rest = 0, toned = 0;
    const look = () => {
      const was = edge, at = goal, now = performance.now();
      readEdge(); settle(); hide(menu || first());
      if (now - toned > 90) { toned = now; tone(); }
      if (Math.min(was, edge) < y + 200) draw();
      if (goal !== at) wake();
    };
    const onScroll = () => {
      if (!tick) tick = requestAnimationFrame(() => { tick = 0; look(); });
      clearTimeout(rest);
      rest = window.setTimeout(() => { look(); rested(); }, 450); // things that slide in at the side once the page has moved
      // not for a hair's breadth, and not for the jump to the top of a page that has just opened
      if (small.matches && !press && Math.abs(window.scrollY - restY) > 16 && performance.now() - turnedAt.current > 700) { slip = 0; setSlim(true); }
    };
    turn.current = (settled) => { look(); if (settled) rested(); };
    const onMenu = (e: Event) => { menu = !!(e as CustomEvent).detail; hide(menu || first(), true); if (!menu) rested(); };
    const onResize = () => { measure(); readEdge(); settle(); tone(); wake(); };
    const ro = new ResizeObserver(onResize); // the word gets its font late, the page grows as it loads
    ro.observe(w0);
    if (page.current) ro.observe(page.current);

    measure(); readEdge(); settle();
    y = n = goal;
    tone();
    let t = 0, hello = 0, turned: number[] = [];
    const show = () => { arrived = true; el.style.visibility = 'visible'; if (reduce) { w = target(); draw(); } if (!away) nudge(); wake(); hello = window.setTimeout(rested, 2600); }; // it shows itself whole first
    hide(first());
    if (arrived) { w = target(); el.style.visibility = 'visible'; draw(); turned = [680, 1100, 1800].map((ms) => window.setTimeout(() => turn.current?.(ms > 700), ms)); } // the page is still turning: what it stands on can be seen only when that is over
    else { draw(); t = window.setTimeout(show, 1400); }

    const holds = [a, ...grips.current.filter((s): s is HTMLSpanElement => !!s)];
    holds.forEach((s) => s.addEventListener('pointerdown', down as EventListener));
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    a.addEventListener('pointerenter', over);
    a.addEventListener('pointerleave', out);
    a.addEventListener('focus', focus);
    a.addEventListener('blur', out);
    a.addEventListener('keydown', key);
    a.addEventListener('click', clicked);
    window.addEventListener('samole:contact', onMenu);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(tick); clearTimeout(t); clearTimeout(hello); clearTimeout(rest); turned.forEach(clearTimeout); ro.disconnect();
      document.documentElement.style.cursor = '';
      clearTimeout(hint);
      holds.forEach((s) => s.removeEventListener('pointerdown', down as EventListener));
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
      a.removeEventListener('pointerenter', over);
      a.removeEventListener('pointerleave', out);
      a.removeEventListener('focus', focus);
      a.removeEventListener('blur', out);
      a.removeEventListener('keydown', key);
      a.removeEventListener('click', clicked);
      clearTimeout(late);
      window.removeEventListener('samole:contact', onMenu);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [on, page]);
  // another page: it steps in or out, and looks at what it stands on once the page has settled
  useEffect(() => {
    turnedAt.current = performance.now();
    const t = [30, 400, 900].map((ms) => window.setTimeout(() => turn.current?.(ms > 700), ms));
    return () => t.forEach(clearTimeout);
  }, [bare]);

  if (!on) return null;
  const label = tx("Let's chat", 'მომწერე');
  const drop = (fill: string, ink: string) => (
    <>
      <path data-body="" fill={fill} />
      <path data-up="" className="et-arc et-up" fill="none" stroke={fill} strokeWidth="4" strokeLinecap="round" />
      <path data-down="" className="et-arc et-down" fill="none" stroke={fill} strokeWidth="4" strokeLinecap="round" />
      <text data-word="" x="0" y="4.5" textAnchor="end" fill={ink} fontSize="15" style={{ opacity: 0 }}>{label}</text>
      <g data-icon="" className="et-icon" style={{ color: ink }}><g transform={`translate(${-GLYPH / 2} ${-GLYPH / 2})`}><WhatsAppGlyph size={GLYPH} color="currentColor" /></g></g>
    </>
  );
  return (
    <div ref={box} className="et pointer-events-none fixed right-0 top-0 z-[66] h-0 w-0" style={{ visibility: 'hidden' }}>
      {/* named for the page transitions: it stays where it is while a card grows into its page */}
      <svg className="absolute right-0 top-[-90px]" width="220" height="180" viewBox="-220 -90 220 180" aria-hidden style={{ viewTransitionName: 'edge-tab' }}>
        <defs><clipPath id="et-page"><rect data-sheet="" className="et-sheet" x="-4000" y="0" width="4000" height="4000" /></clipPath></defs>
        <g className="et-under">{drop('#fff', '#111')}</g>
        <g className="et-page">{drop('#0d0d0d', '#fff')}</g>
      </svg>
      {/* the arcs and the root of the drop, to take it by */}
      <span ref={(s) => { grips.current[0] = s; }} className="et-grip et-grip-up pointer-events-auto absolute right-0 block touch-none" aria-hidden />
      <span ref={(s) => { grips.current[1] = s; }} className="et-grip et-grip-down pointer-events-auto absolute right-0 block touch-none" aria-hidden />
      <a
        ref={link}
        href={WA_URL}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        aria-label={tx("Let's chat on WhatsApp. The up and down arrow keys move this tab.", 'მომწერე WhatsApp-ზე. ზედა და ქვედა ისრებით ჩანართი გადაადგილდება.')}
        className="et-link pointer-events-auto absolute right-0 block touch-none outline-none"
      />
      <style dangerouslySetInnerHTML={{ __html: `
        .et-link, .et-grip { cursor: grab; }
        .et-link { height: 64px; top: -32px; -webkit-user-drag: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
        .et[data-drag] :is(.et-link, .et-grip) { cursor: grabbing; }
        .et[data-away] .et-grip { display: none; }
        .et-grip-up { width: 30px; height: 36px; top: -68px; }
        .et-grip-down { width: 50px; height: 42px; top: 32px; }
        .et-link:focus-visible { outline: none !important; box-shadow: none !important; }
        .et-page { transition: opacity .25s ease; }
        .et[data-light] .et-page { opacity: 0; }
        .et:not([data-light]):not([data-split]) .et-under > [data-body] { stroke: rgba(255,255,255,.3); stroke-width: 1.5; } /* a thin light rim, so the black one does not sink into a dark picture */
        .et-icon { transition: color .2s ease; }
        .et[data-open] .et-icon { color: #25D366 !important; }
        .et[data-split] .et-page { clip-path: url(#et-page); }
        .et-sheet { rx: 28px; }
        .et-arc { transition: opacity .25s ease, translate .35s cubic-bezier(.22,1,.36,1); }
        .et-up { opacity: 0; translate: 0 8px; }
        .et:is([data-open], [data-drag], [data-hint]) .et-up, .et:has(.et-grip:hover) .et-up { opacity: 1; translate: 0 0; }
        .et:is([data-away], [data-slim]) .et-arc { opacity: 0 !important; }
        .et:has(.et-link:focus-visible) .et-page > [data-body], .et:has(.et-link:focus-visible) .et-under > [data-body] { stroke: #ff4306; stroke-width: 2.5; }
        @media (min-width: 640px) { .et-sheet { rx: 44px; } }
        @media (max-width: 639px) {
          /* one large place for the thumb: all of it opens the chat, and a drag up or down moves it */
          .et-link { height: 96px; top: -48px; }
          .et-grip { display: none; }
          /* the small one takes no more of the page than it needs */
          .et[data-slim] .et-link { height: 64px; top: -32px; }
        }
        @media (prefers-reduced-motion: reduce) { .et-arc, .et-page, .et-icon { transition: none; } }
      ` }} />
    </div>
  );
}
