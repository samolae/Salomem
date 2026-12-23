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
 */
export type LightboxItem = { src: string; alt: string; video?: boolean; whiteBg?: boolean; brand?: string; logo?: string };

/** a reel's still, shown until it plays */
export const stillOf = (src: string) => src.includes('/video/upload/')
  ? src.replace(/\/video\/upload\/(f_auto,q_auto\/)?/, '/video/upload/so_1,w_480,c_limit,q_auto,f_auto/').replace(/\.(mp4|mov|webm)$/i, '.jpg')
  : src.startsWith('/ai/') ? src.replace(/\.mp4$/, '.jpg') : undefined;

type Props = { items: LightboxItem[]; index: number; onClose: () => void; onIndex: (i: number) => void };

export function Lightbox({ index, items, ...rest }: Omit<Props, 'index'> & { index: number | null }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {index !== null && items[index] && <Viewer key="viewer" index={index} items={items} {...rest} />}
    </AnimatePresence>,
    document.body
  );
}

const GAP = 24; // px between two pictures
const SLOP = 8; // px before a touch is a drag
const K = 230, C = 2 * Math.sqrt(K); // the spring of the row: it arrives softly and never swings past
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
  // the picture that is leaving stays until the row has moved on
  const [last, setLast] = useState(index), before = useRef(index);
  if (before.current !== index) { setLast(before.current); before.current = index; }

  useEffect(() => {
    const release = holdPage();
    const onKey = (e: KeyboardEvent) => {
      const { index: i, items: all } = live.current;
      if (e.key === 'Escape') live.current.onClose();
      if (e.key === 'ArrowLeft' && i > 0) live.current.onIndex(i - 1);
      if (e.key === 'ArrowRight' && i < all.length - 1) live.current.onIndex(i + 1);
    };
    window.addEventListener('keydown', onKey);
    // Android's own way back closes the picture instead of leaving the page
    let watcher: { destroy: () => void; onclose: (() => void) | null } | null = null;
    try {
      const W = (window as { CloseWatcher?: new () => NonNullable<typeof watcher> }).CloseWatcher;
      if (W) { watcher = new W(); watcher.onclose = () => live.current.onClose(); }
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
      wall.current!.style.opacity = left;
      bars.current!.style.opacity = (1 - Math.min(1, away * 6)).toFixed(3);
    };
    const frame = (now: number) => {
      raf = 0;
      let dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
      if (drag?.axis) { draw(); prev = 0; return; }
      if (calm()) { x = tox; y = toy; vx = vy = 0; }
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        vx += ((tox - x) * K - vx * C) * h; x += vx * h;
        vy += ((toy - y) * K - vy * C) * h; y += vy * h;
      }
      if (Math.abs(tox - x) + Math.abs(toy - y) < 0.3 && Math.abs(vx) + Math.abs(vy) < 6) { x = tox; y = toy; vx = vy = 0; draw(); prev = 0; return; }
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
      if (gone) return;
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
      if (gone || e.button || zoomed() || t.closest('button, a')) return;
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
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      onClick={onClose}
      role="dialog" aria-modal="true" aria-label={item.alt}
      style={{ fontFamily: T.font, touchAction: 'pinch-zoom' }}
    >
      <div ref={wall} className="absolute inset-0 bg-white sm:bg-white/90 sm:backdrop-blur-xl" />
      <div ref={row} className="absolute inset-0 will-change-transform">
        {shown.map((i) => (
          <div key={i} className="absolute inset-0 flex items-center justify-center px-2 py-[60px] sm:p-10" style={{ transform: `translateX(calc(var(--step, 100vw) * ${i}))` }} aria-hidden={i !== index || undefined}>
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
        <button type="button" onClick={onClose} aria-label={tx('Close', 'დახურვა')} className={`${pillCls()} max-sm:h-11 absolute top-3 right-3 z-10`}>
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
