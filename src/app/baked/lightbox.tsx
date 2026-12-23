import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { IMG } from '../lib/cld';
import { enhance } from '../media';
import { holdPage } from '../lib/soft-scroll';
import { useI18n } from './i18n';
import { T, pillCls } from './ui';

/*
 * The open picture. All of them lie side by side in one row, and the row
 * follows the hand:
 *   sideways   a swipe, a drag with the mouse or two fingers on a trackpad
 *              turn to the next one, one at a time, softly;
 *   up, down   takes the picture away and goes back to the page.
 * The arrows and the arrow keys move the same row.
 *
 * A picture grows out of its tile on the page and goes back into it, or into
 * the tile of the one that is open by then, if that one is on the screen.
 */
export type LightboxItem = { src: string; alt: string; video?: boolean; whiteBg?: boolean; brand?: string; logo?: string };

/** a reel's still, shown until it plays */
export const stillOf = (src: string) => src.includes('/video/upload/')
  ? src.replace(/\/video\/upload\/(f_auto,q_auto\/)?/, '/video/upload/so_1,w_480,c_limit,q_auto,f_auto/').replace(/\.(mp4|mov|webm)$/i, '.jpg')
  : src.startsWith('/ai/') ? src.replace(/\.mp4$/, '.jpg') : undefined;

/* ---- the tile a picture comes from ---- */
type Pic = HTMLImageElement | HTMLVideoElement;
type Box = { x: number; y: number; w: number; h: number; r: number };
const area = (r: DOMRect) => r.width * r.height;
let pressed: { pic: Pic; t: number } | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.('button, a, [role="button"]');
    const pics = b ? [...b.querySelectorAll<Pic>('img, video')] : [];
    const pic = pics.sort((p, q) => area(q.getBoundingClientRect()) - area(p.getBoundingClientRect()))[0];
    pressed = pic ? { pic, t: performance.now() } : null;
  }, true);
}
/** the same picture under all its addresses: any size, any format, a film and its still */
const id = (u: string) => decodeURIComponent(u).replace(/^https?:\/\/[^/]+/, '').replace(/^.*\/upload\/(?:[^/]*[_,][^/]*\/)*?(?=v\d+\/|[^/]+$)/, '').replace(/^\/m\//, '/').replace(/\.[a-z0-9]+$/i, '').replace(/\.\d+$/, '').replace(/^\//, '');
const srcOf = (p: Pic) => (p instanceof HTMLVideoElement ? p.poster || p.currentSrc || p.src : p.currentSrc || p.src);
const isOf = (p: Pic, item: LightboxItem) => id(srcOf(p)) === id(item.src) || (p instanceof HTMLVideoElement && id(p.currentSrc || p.src) === id(item.src)) || id(p.getAttribute('src') ?? '') === id(item.src);
/** what is seen of it on the page, and its own proportion; null when it cannot be the start or the end of a flight */
function boxOf(p: Pic, item: LightboxItem): { box: Box; ratio: number } | null {
  if (item.whiteBg || !p.isConnected || getComputedStyle(p).visibility === 'hidden') return null;
  const [nw, nh] = p instanceof HTMLVideoElement ? [p.videoWidth, p.videoHeight] : [p.naturalWidth, p.naturalHeight];
  const a = p.getBoundingClientRect();
  if (!nw || !nh || a.width < 24) return null;
  let l = a.left, t = a.top, r = a.right, b = a.bottom, round = parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0;
  for (let q = p.parentElement; q && q !== document.body; q = q.parentElement) {
    const cs = getComputedStyle(q);
    if (cs.overflowX !== 'hidden') continue;
    const c = q.getBoundingClientRect();
    if (c.left > l + 0.5 || c.right < r - 0.5 || c.top > t + 0.5 || c.bottom < b - 0.5 || Math.abs(c.width - a.width) < 2) round = Math.max(round, parseFloat(cs.borderTopLeftRadius) || 0);
    l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); b = Math.min(b, c.bottom);
  }
  const seen = Math.max(0, Math.min(r, window.innerWidth) - Math.max(l, 0)) * Math.max(0, Math.min(b, window.innerHeight) - Math.max(t, 0));
  if (r - l < 24 || b - t < 24 || seen < (r - l) * (b - t) * 0.35) return null;
  return { box: { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t, r: round }, ratio: nw / nh };
}
/** the tile of a picture: the one that was pressed, or the largest of its kind on the screen */
function tileOf(item: LightboxItem, first?: Pic | null) {
  const all = first && isOf(first, item) ? [first] : [...document.querySelectorAll<Pic>('main img, main video')].filter((p) => isOf(p, item));
  return all.map((p) => ({ pic: p, at: boxOf(p, item) })).filter((x): x is { pic: Pic; at: { box: Box; ratio: number } } => !!x.at)
    .sort((p, q) => q.at.box.w * q.at.box.h - p.at.box.w * p.at.box.h)[0] ?? null;
}

type Props = { items: LightboxItem[]; index: number; onClose: () => void; onIndex: (i: number) => void };

export function Lightbox({ index, items, ...rest }: Omit<Props, 'index'> & { index: number | null }) {
  // every opening is a new viewer: one that is still on its way out must not be taken for it
  const n = useRef(0), was = useRef(index);
  if (was.current !== index) { if (was.current === null) n.current++; was.current = index; }
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {index !== null && items[index] && <Viewer key={n.current} index={index} items={items} {...rest} />}
    </AnimatePresence>,
    document.body
  );
}

const GAP = 24; // px between two pictures
const SLOP = 8; // px before a touch is a drag
const K = 190, C = 2 * Math.sqrt(K); // the spring of the row: it arrives softly and never swings past
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** what the fingers on a trackpad still send after the picture has gone must not move the page */
function swallowWheel() {
  let t = 0;
  const end = () => { clearTimeout(t); window.removeEventListener('wheel', eat, { capture: true }); };
  const eat = (e: WheelEvent) => { e.preventDefault(); e.stopPropagation(); clearTimeout(t); t = window.setTimeout(end, 140); };
  window.addEventListener('wheel', eat, { capture: true, passive: false });
  t = window.setTimeout(end, 140);
}

function Viewer({ items, index, onClose, onIndex }: Props) {
  const { tx } = useI18n();
  const box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const live = useRef({ index, items, onClose, onIndex }); live.current = { index, items, onClose, onIndex };
  const go = useRef<(i: number) => void>(() => {});
  const shut = useRef<() => void>(onClose); // every way out but the drag
  // decided once, before the first paint: does it grow out of a tile?
  const [from] = useState(() => (pressed && performance.now() - pressed.t < 700 && !calm() ? tileOf(items[index], pressed.pic) : null));
  // the picture that is leaving stays until the row has moved on
  const [last, setLast] = useState(index), before = useRef(index);
  if (before.current !== index) { setLast(before.current); before.current = index; }

  useEffect(() => {
    const release = holdPage();
    const onKey = (e: KeyboardEvent) => {
      const { index: i, items: all } = live.current;
      if (e.key === 'Escape') shut.current();
      if (e.key === 'ArrowLeft' && i > 0) live.current.onIndex(i - 1);
      if (e.key === 'ArrowRight' && i < all.length - 1) live.current.onIndex(i + 1);
    };
    window.addEventListener('keydown', onKey);
    // Android's own way back closes the picture instead of leaving the page
    let watcher: { destroy: () => void; onclose: (() => void) | null } | null = null;
    try {
      const W = (window as { CloseWatcher?: new () => NonNullable<typeof watcher> }).CloseWatcher;
      if (W) { watcher = new W(); watcher.onclose = () => shut.current(); }
    } catch { /* without a tap before it the browser gives none */ }
    return () => { release(); window.removeEventListener('keydown', onKey); if (watcher) { watcher.onclose = null; watcher.destroy(); } };
  }, []);

  useLayoutEffect(() => {
    const el = box.current!, tr = row.current!;
    let W = el.clientWidth, H = el.clientHeight, step = W + GAP;
    // where the row is, how fast it goes and where it wants to be
    let x = -live.current.index * step, y = 0, vx = 0, vy = 0, tox = x, toy = 0, raf = 0, prev = 0, gone = false;
    const draw = () => {
      const away = Math.min(1, Math.abs(y) / H);
      tr.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)${away ? ` scale(${(1 - away * 0.14).toFixed(4)})` : ''}`;
      // it shrinks around the picture that is held, not around the start of the row
      tr.style.transformOrigin = `${(-x + W / 2).toFixed(1)}px 50%`;
      const left = (1 - Math.min(1, away * 2.2) * 0.8).toFixed(3);
      const veil = flight ? clamp(flight.p, 0, 1) : 1;
      wall.current!.style.opacity = (+left * veil).toFixed(3);
      bars.current!.style.opacity = ((1 - Math.min(1, away * 6)) * veil * veil).toFixed(3);
    };

    // ---- the flight between the tile (p = 0) and the open picture (p = 1) ----
    type Flight = { pic: Pic; tile: Pic; at: Box; open: Box; sc: number; p: number; v: number; to: 0 | 1 };
    let flight: Flight | null = null;
    const pose = () => {
      const f = flight!;
      const { at, open, p } = f, q = 1 - p;
      const s0 = Math.max(at.w / open.w, at.h / open.h), s = s0 * q + p;
      // as in the tile it is cut to the tile's shape; the cut opens as it grows
      const cx = Math.max(0, ((open.w - at.w / s0) / 2) * q), cy = Math.max(0, ((open.h - at.h / s0) / 2) * q);
      const st = f.pic.style;
      st.transform = `translate(${(((at.x - open.x) * q) / f.sc).toFixed(2)}px, ${(((at.y - open.y) * q) / f.sc).toFixed(2)}px) scale(${s.toFixed(4)})`;
      st.clipPath = `inset(${(cy / f.sc).toFixed(2)}px ${(cx / f.sc).toFixed(2)}px round ${(((at.r * q) / s0 + open.r * p) / f.sc).toFixed(2)}px)`;
      st.boxShadow = p > 0.98 ? '' : 'none';
    };
    const land = () => {
      const f = flight!;
      flight = null;
      f.tile.style.visibility = '';
      if (f.to) { f.pic.style.transform = f.pic.style.clipPath = f.pic.style.boxShadow = ''; return; }
      el.style.visibility = 'hidden'; el.style.pointerEvents = 'none';
      live.current.onClose();
    };
    const picNow = () => tr.querySelector<Pic>(`[data-slide="${live.current.index}"] :is(img, video)`);
    /** back into its tile; false when there is none to go to */
    const home = () => {
      if (flight) { if (flight.to) { flight.to = 0; gone = true; tox = -live.current.index * step; toy = 0; el.style.pointerEvents = 'none'; wake(); } return true; }
      if (calm()) return false;
      const pic = picNow(), tile = tileOf(live.current.items[live.current.index], from?.pic);
      if (!pic || !tile) return false;
      const r = pic.getBoundingClientRect();
      if (r.width < 24) return false;
      gone = true; tox = x; toy = y; vx = vy = 0; // the row stays as the hand left it
      el.style.pointerEvents = 'none'; // the page can be used again at once
      const sc = 1 - Math.min(1, Math.abs(y) / H) * 0.14;
      if (pic instanceof HTMLVideoElement) { pic.pause(); pic.controls = false; }
      tile.pic.style.visibility = 'hidden';
      flight = { pic, tile: tile.pic, at: tile.at.box, open: { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r: 8 }, sc, p: 1, v: 0, to: 0 };
      wake();
      return true;
    };
    shut.current = () => { if (!gone && !home()) { gone = true; live.current.onClose(); } };
    const frame = (now: number) => {
      raf = 0;
      let dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
      if (drag?.axis) { draw(); prev = 0; return; }
      if (calm()) { x = tox; y = toy; vx = vy = 0; }
      if (flight) {
        const f = flight, k = f.to ? 160 : 270, c = 2 * Math.sqrt(k) * (f.to ? 0.88 : 1);
        for (let d = dt; d > 0; d -= 1 / 240) { const h = Math.min(d, 1 / 240); f.v += ((f.to - f.p) * k - f.v * c) * h; f.p += f.v * h; }
        if (Math.abs(f.to - f.p) < (f.to ? 0.002 : 0.006) && Math.abs(f.v) < (f.to ? 0.03 : 0.12)) { f.p = f.to; pose(); draw(); land(); if (gone) return; } else pose();
      }
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        vx += ((tox - x) * K - vx * C) * h; x += vx * h;
        vy += ((toy - y) * K - vy * C) * h; y += vy * h;
      }
      if (!flight && Math.abs(tox - x) + Math.abs(toy - y) < 0.3 && Math.abs(vx) + Math.abs(vy) < 6) { x = tox; y = toy; vx = vy = 0; draw(); prev = 0; return; }
      draw(); wake();
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    go.current = (i) => { tox = -i * step; wake(); };

    const turn = (d: -1 | 1) => {
      const { index: i, items: all, onIndex: to } = live.current, n = clamp(i + d, 0, all.length - 1);
      tox = -n * step; wake();
      if (n !== i) to(n);
    };
    const leave = (dir: number) => {
      if (gone || home()) return;
      gone = true; toy = dir * H * 0.9; wake();
      live.current.onClose();
    };

    // ---- a finger or the mouse ----
    type Drag = { id: number; x: number; y: number; x0: number; axis: '' | 'x' | 'y'; lx: number; ly: number; t: number; ux: number; uy: number };
    let drag: Drag | null = null, fingers = 0, dragged = 0;
    const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.02;
    const down = (e: PointerEvent) => {
      fingers++;
      if (fingers > 1) { cancel(); return; } // two fingers: a closer look
      const t = e.target as Element;
      if (gone || (flight && flight.p < 0.5) || e.button || zoomed() || t.closest('button, a')) return;
      // the line and the buttons of a film stay its own
      const film = t.closest('video');
      if (film && e.clientY > film.getBoundingClientRect().bottom - 60) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: x, axis: '', lx: e.clientX, ly: e.clientY, t: e.timeStamp, ux: 0, uy: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.axis) {
        if (Math.hypot(dx, dy) < SLOP) return;
        drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        drag.x = e.clientX; drag.y = e.clientY; drag.x0 = x; vx = vy = 0;
        try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
        el.toggleAttribute('data-drag', true);
        return;
      }
      const dt = Math.max(1, e.timeStamp - drag.t) / 1000;
      drag.ux = drag.ux * 0.5 + ((e.clientX - drag.lx) / dt) * 0.5; drag.uy = drag.uy * 0.5 + ((e.clientY - drag.ly) / dt) * 0.5;
      drag.lx = e.clientX; drag.ly = e.clientY; drag.t = e.timeStamp;
      if (drag.axis === 'x') {
        const to = drag.x0 + dx, end = -(live.current.items.length - 1) * step;
        x = to > 0 ? to * 0.3 : to < end ? end + (to - end) * 0.3 : to; // past the first and the last it only gives a little
      } else y = dy;
      wake();
    };
    const cancel = () => {
      if (drag?.axis) { dragged = performance.now(); el.toggleAttribute('data-drag', false); }
      drag = null; toy = 0; tox = -live.current.index * step; wake();
    };
    const up = (e: PointerEvent) => {
      fingers = Math.max(0, fingers - 1);
      const d = drag;
      if (!d || e.pointerId !== d.id) return;
      drag = null;
      if (!d.axis) return;
      dragged = performance.now(); el.toggleAttribute('data-drag', false);
      const held = e.timeStamp - d.t > 90; // stopped before letting go
      const ux = held ? 0 : clamp(d.ux, -4000, 4000), uy = held ? 0 : clamp(d.uy, -4000, 4000);
      if (d.axis === 'x') {
        vx = ux;
        const off = x + live.current.index * step;
        if (ux < -350 || (off < -step * 0.28 && ux < 200)) turn(1);
        else if (ux > 350 || (off > step * 0.28 && ux > -200)) turn(-1);
        else { tox = -live.current.index * step; wake(); }
      } else {
        vy = uy;
        if (Math.abs(uy) > 500 ? uy * y > 0 : Math.abs(y) > Math.min(130, H * 0.17)) leave(Math.sign(y) || 1);
        else { toy = 0; wake(); }
      }
    };
    const lost = () => { fingers = Math.max(0, fingers - 1); cancel(); };
    // the click that ends a drag is not a click on the page behind
    const click = (e: MouseEvent) => { if (performance.now() - dragged < 80) { e.stopPropagation(); e.preventDefault(); } };

    // ---- two fingers on a trackpad, a wheel ----
    const born = performance.now();
    let sum = 0, sumY = 0, lastD = 0, lastT = 0, locked = 0, quiet = 0, fresh = false;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || zoomed()) return;
      e.preventDefault();
      if (gone || drag) return;
      const now = e.timeStamp, unit = e.deltaMode === 1 ? 36 : 1; // the hand's own time, not that of a busy page
      const dx = (e.shiftKey ? e.deltaX || e.deltaY : e.deltaX) * unit, dy = e.shiftKey ? 0 : e.deltaY * unit, d = Math.hypot(dx, dy);
      const gap = now - lastT, pause = gap > 300 || (gap > 120 && (!locked || d > lastD)); lastT = now;
      // what is left of the scrolling that was going on when the picture opened is not meant for it
      if (pause) { sum = sumY = 0; locked = 0; fresh = true; }
      else if (!fresh && now - born < 1500) return;
      else if (locked && now - locked > 260 && d > lastD * 1.4 + 6) { sum = sumY = 0; locked = 0; } // a new push while the old one is still fading
      lastD = d;
      clearTimeout(quiet); quiet = window.setTimeout(() => { if (!gone && !drag) { tox = -live.current.index * step; toy = 0; wake(); } }, 130);
      if (locked) return;
      sum += dx; sumY += dy;
      if (Math.abs(sum) >= Math.abs(sumY)) {
        toy = 0; tox = -live.current.index * step - clamp(sum, -70, 70) * 1.1;
        if (Math.abs(sum) > 70) { locked = now; turn(sum > 0 ? 1 : -1); }
      } else {
        tox = -live.current.index * step; toy = -clamp(sumY, -180, 180) * 0.7;
        if (Math.abs(sumY) > 180) { locked = now; swallowWheel(); leave(-Math.sign(sumY)); }
      }
      wake();
    };

    const size = () => { W = el.clientWidth; H = el.clientHeight; step = W + GAP; tr.style.setProperty('--step', `${step}px`); x = tox = -live.current.index * step; draw(); };
    size();
    window.addEventListener('resize', size);
    const pic = from && picNow();
    if (from && pic) {
      // until the sharp one is here it wears the picture of its tile, at the size it will have
      const { box: at, ratio } = from.at, small = W < 640;
      const mw = small ? W - 16 : Math.min(W * 0.9, W - 80), mh = small ? H - 124 : H * 0.84, w = Math.min(mw, mh * ratio);
      const st = pic.style, wear = from.pic instanceof HTMLVideoElement ? from.pic.poster : srcOf(from.pic);
      st.width = `${w}px`; st.height = `${w / ratio}px`; st.background = `url("${wear}") center / cover no-repeat`;
      const r = pic.getBoundingClientRect();
      from.pic.style.visibility = 'hidden';
      flight = { pic, tile: from.pic, at, open: { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r: 8 }, sc: 1, p: 0, v: 0, to: 1 };
      pose(); draw(); wake();
      window.addEventListener('resize', () => { st.width = st.height = ''; }, { once: true });
    }
    // a picture that is zoomed in is moved about as usual
    const zoom = () => { el.style.touchAction = zoomed() ? 'auto' : 'pinch-zoom'; };
    window.visualViewport?.addEventListener('resize', zoom);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    el.addEventListener('click', click, true);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      if (flight) flight.tile.style.visibility = '';
      cancelAnimationFrame(raf); clearTimeout(quiet);
      window.removeEventListener('resize', size);
      window.visualViewport?.removeEventListener('resize', zoom);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
      el.removeEventListener('click', click, true);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  useLayoutEffect(() => { go.current(index); }, [index]);

  const item = items[index];
  const shown = [index - 1, index, index + 1, last].filter((i, n, all) => i >= 0 && i < items.length && all.indexOf(i) === n).sort((a, b) => a - b);
  return (
    <motion.div
      ref={box}
      className="fixed inset-0 z-[9998] overflow-hidden select-none cursor-grab data-[drag]:cursor-grabbing"
      initial={from ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      onClick={() => shut.current()}
      role="dialog" aria-modal="true" aria-label={item.alt}
      style={{ fontFamily: T.font, touchAction: 'pinch-zoom' }}
    >
      <div ref={wall} className="absolute inset-0 bg-white sm:bg-white/90 sm:backdrop-blur-xl" />
      <div ref={row} className="absolute inset-0 will-change-transform">
        {shown.map((i) => (
          <div key={i} data-slide={i} className="absolute inset-0 flex items-center justify-center px-2 py-[60px] sm:p-10" style={{ transform: `translateX(calc(var(--step, 100vw) * ${i}))` }} aria-hidden={i !== index || undefined}>
            <Slide item={items[i]} on={i === index} />
          </div>
        ))}
      </div>
      <div ref={bars}>
        {item.brand && (
          <div className="absolute top-3 left-3 z-10 flex max-w-[calc(100%-116px)] items-center gap-2.5 rounded-lg bg-white/95 pl-1.5 pr-3.5 py-1.5 max-sm:h-11 shadow-[0_6px_24px_rgba(0,0,0,0.10)]" onClick={(e) => e.stopPropagation()}>
            {item.logo && <img {...IMG.logo(item.logo)} alt="" width="36" height="36" className="h-8 w-8 sm:h-9 sm:w-9 rounded-md object-cover" />}
            <span className="truncate pl-1.5 text-[15px] sm:text-[16px] text-[#111]" style={{ fontWeight: 500 }}>{item.brand}</span>
          </div>
        )}
        <button type="button" onClick={(e) => { e.stopPropagation(); shut.current(); }} aria-label={tx('Close', 'დახურვა')} className={`${pillCls()} max-sm:h-11 absolute top-3 right-3 z-10`}>
          <X size={14} /> {tx('close', 'დახურვა')}
        </button>
        {items.length > 1 && (
          <div className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] sm:bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label={tx('Previous', 'წინა')} disabled={index === 0} onClick={() => onIndex(index - 1)} className={`${pillCls()} max-sm:h-11 disabled:opacity-40`}><ChevronLeft size={15} /></button>
            <span className="text-[13px] text-[#6e6e6e] tabular-nums whitespace-nowrap px-2">{index + 1} / {items.length}</span>
            <button type="button" aria-label={tx('Next', 'შემდეგი')} disabled={index === items.length - 1} onClick={() => onIndex(index + 1)} className={`${pillCls()} max-sm:h-11 disabled:opacity-40`}><ChevronRight size={15} /></button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

const FIT = 'relative rounded-lg max-w-full sm:max-w-[90vw] max-h-[calc(100svh-124px)] sm:max-h-[84vh] cursor-[inherit]';

function Slide({ item, on }: { item: LightboxItem; on: boolean }) {
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = film.current;
    if (!v) return;
    if (on) v.play().catch(() => { /* its own play button is there */ }); else v.pause();
  }, [on]);
  return item.video ? (
    <video
      ref={film} src={item.src} poster={stillOf(item.src)} controls={on} preload={on ? 'auto' : 'metadata'} playsInline
      onClick={(e) => e.stopPropagation()}
      className={`${FIT} bg-black shadow-[0_30px_80px_rgba(0,0,0,0.25)]`}
    />
  ) : (
    <img
      {...enhance('img', { ...IMG.full(item.src), className: 'object-contain' })} alt={item.alt} draggable={false}
      onClick={(e) => e.stopPropagation()}
      className={`${FIT} object-contain shadow-[0_30px_80px_rgba(0,0,0,0.2)] ${item.whiteBg ? 'bg-white p-4' : ''}`}
    />
  );
}
