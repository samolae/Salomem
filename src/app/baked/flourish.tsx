import { useEffect, useRef, useState, type ReactNode, useId } from 'react';
import { m as motion, useReducedMotion } from 'motion/react';
import { useI18n } from './i18n';
import { BookButton } from './booking';
import { T } from './ui';
import { SPRING } from '../lib/motion';

/** The name set edge to edge in a variable font whose weight breathes from
 *  hairline to black and back (3s, ease-in-out, alternating). The size is
 *  fitted to the widest moment, the black weight, so it never overflows. */
// T comes from ui.tsx, which imports this file, so it is read at render time
const NAME_CSS = `
@font-face { font-family: 'Unbounded'; src: url('/fonts/unbounded-name.woff2') format('woff2'); font-weight: 200 900; font-style: normal; font-display: swap; }
@keyframes name-wght { from { font-variation-settings: "wght" 200; } to { font-variation-settings: "wght" 900; } }
.name-breathe { animation: name-wght 3s ease-in-out -0.3s infinite alternate; }
.name-breathe[data-off] { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .name-breathe { animation: none; font-variation-settings: "wght" 900; } }
`;
export function FullWidthName() {
  const box = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // the font (Unbounded, variable weight) is our own 3 KB copy holding just these letters
    // (public/fonts/unbounded-name.woff2), declared in NAME_CSS
    const b = box.current, t = txt.current;
    if (!b || !t) return;
    const fit = () => {
      // measure at the black weight, the widest the word ever gets. Transitions are off while
      // measuring: with reduced motion the site gives every change a tiny transition, and the
      // size read back was still the old one, so the name came out about three times too big
      const anim = t.style.animation;
      t.style.transition = 'none';
      t.style.animation = 'none';
      t.style.fontVariationSettings = '"wght" 900';
      t.style.fontSize = '100px';
      const avail = b.clientWidth - parseFloat(getComputedStyle(b).paddingLeft) * 2;
      t.style.fontSize = `${(100 * avail) / t.scrollWidth}px`;
      t.style.fontVariationSettings = '';
      t.style.animation = anim;
      void t.offsetWidth; // settle the new size before transitions come back
      t.style.transition = '';
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // the weight animation runs on the main thread every frame: only while the name is on screen
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) delete t.dataset.off; else t.dataset.off = ''; });
    io.observe(b);
    document.fonts?.load('900 100px Unbounded').then(fit).catch(() => {});
    document.fonts?.ready.then(fit);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);
  return (
    <div ref={box} aria-hidden className="-mt-6 sm:-mt-10 px-3 sm:px-4 select-none overflow-hidden">
      <style dangerouslySetInnerHTML={{ __html: NAME_CSS }} />
      <span ref={txt} data-off="" className="name-breathe mx-auto block whitespace-nowrap leading-[0.9] text-[#111] text-center"
        style={{ fontFamily: '"Unbounded", ' + T.display, fontSize: '8.4vw', letterSpacing: '-0.02em', width: 'max-content' }}>
        Salome Mosiava
      </span>
    </div>
  );
}

/* ── 1. Leaning pills: WhatsApp and Book a call ─────────────────────── */

export const WA_URL = 'https://wa.me/995598671416';

/** Gmail's own mark. Drawn into the page, not fetched: as a file it came in only once the menu was open, late */
export function GmailGlyph({ size = 22 }: { size?: number }) {
  const id = `gm${useId().replace(/\W/g, '')}`; // two of them on a page must not share their colours
  return (
    <svg width={size} height={(size * 204) / 256} viewBox="0 0 256 204" className="shrink-0" aria-hidden>
      <defs>
      <linearGradient id={`${id}a`} x1="165" x2="165" y1="44" y2="166" gradientUnits="userSpaceOnUse"><stop stopColor="#60d673"/><stop offset=".17" stopColor="#42c868"/><stop offset=".39" stopColor="#0ebc5f"/><stop offset=".62" stopColor="#00a9bb"/><stop offset=".86" stopColor="#3c90ff"/><stop offset="1" stopColor="#3186ff"/>
      </linearGradient>
      <linearGradient id={`${id}b`} x1="8" x2="184" y1="46.13" y2="46.13" gradientUnits="userSpaceOnUse"><stop offset=".08" stopColor="#ff63a0"/><stop offset=".3" stopColor="#fc413d"/><stop offset=".5" stopColor="#fc413d"/><stop offset=".65" stopColor="#fc413d"/><stop offset=".72" stopColor="#fc5c30"/><stop offset=".86" stopColor="#feb10c"/><stop offset=".91" stopColor="#fec700"/><stop offset=".96" stopColor="#ffdb0f"/>
      </linearGradient>
      </defs>
      <path fill={`url(#${id}a)`} d="M146 44h38v110c0 6.627-5.373 12-12 12h-20a6 6 0 0 1-6-6z" transform="translate(-11.636 -37.818)scale(1.45454)"/>
      <path fill="#fc413d" d="M55.273 26.182H0v160c0 9.638 7.816 17.454 17.455 17.454h29.09a8.727 8.727 0 0 0 8.728-8.728z"/>
      <path fill={`url(#${id}b)`} d="M39.226 30.456c-8.033-6.752-20.018-5.714-26.77 2.319c-6.752 8.032-5.714 20.017 2.319 26.77l76.078 63.949a8 8 0 0 0 10.295 0l76.078-63.95c8.032-6.752 9.07-18.737 2.318-26.77c-6.752-8.032-18.737-9.07-26.769-2.318L96 78.18z" transform="translate(-11.636 -37.818)scale(1.45454)"/>
    </svg>
  );
}

export function WhatsAppGlyph({ size = 16, color = '#25D366' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill={color}>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3Z" />
    </svg>
  );
}

/** Google Meet's camera mark, in its four colours */
function MeetGlyph({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 87 72" aria-hidden>
      <path fill="#00832D" d="M49.5 36l8.53 9.75 11.47 7.33 2-17.02-2-16.64-11.69 6.44z" />
      <path fill="#0066DA" d="M0 51.5V66c0 3.315 2.685 6 6 6h14.5l3-10.96-3-9.54-9.95-3z" />
      <path fill="#E94235" d="M20.5 0L0 20.5l10.55 3 9.95-3 2.95-9.41z" />
      <path fill="#2684FC" d="M20.5 20.5H0v31h20.5z" />
      <path fill="#00AC47" d="M82.6 8.68L69.5 19.42v33.66l13.16 10.79c1.97 1.54 4.85.135 4.85-2.37V11c0-2.535-2.945-3.925-4.91-2.32zM49.5 36v15.5h-29V72h43c3.315 0 6-2.685 6-6V53.08z" />
      <path fill="#FFBA00" d="M63.5 0h-43v20.5h29V36l20-16.57V6c0-3.315-2.685-6-6-6z" />
    </svg>
  );
}

/**
 * The call to action: two straight pills with one shape. Same height,
 * radius and padding as the site's main button; white for WhatsApp,
 * black for booking a call.
 */
/* Hover motion follows the reference: the pill under the cursor rises and
   straightens, its neighbour leans in toward it on the same spring
   (about 0.4s to settle with a small overshoot). At rest both stay level. */

export function LeaningPills({ className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  const { tx } = useI18n();
  const reduce = useReducedMotion();
  const [hot, setHot] = useState<0 | 1 | null>(null);
  const shape = 'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full text-[15px] leading-none whitespace-nowrap transition-[background-color,box-shadow] duration-200 outline-none focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_#111]';
  // index 0 = left pill, 1 = right pill
  const pose = (i: 0 | 1) => {
    if (reduce || hot === null) return { x: 0, y: 0, rotate: 0, scale: 1 };
    if (hot === i) return { x: 0, y: -3, rotate: 0, scale: 1.04 };
    const toward = i === 0 ? 1 : -1; // lean toward the hovered pill
    return { x: toward * 7, y: 2, rotate: toward * 7, scale: 0.98 };
  };
  const wrap = (i: 0 | 1, child: ReactNode) => (
    <motion.span
      className="inline-flex"
      style={{ transformOrigin: i === 0 ? '100% 100%' : '0% 100%', zIndex: hot === i ? 2 : 1, position: 'relative' }}
      animate={pose(i)}
      transition={SPRING.lively}
      onHoverStart={() => setHot(i)}
      onHoverEnd={() => setHot((h) => (h === i ? null : h))}
      onFocus={() => setHot(i)}
      onBlur={() => setHot((h) => (h === i ? null : h))}
    >
      {child}
    </motion.span>
  );
  return (
    <div className={`inline-flex items-center gap-2 ${className}`} data-cta>
      {wrap(0,
        <a href={WA_URL} target="_blank" rel="noopener noreferrer"
          className={`${shape} bg-white text-[#111] ring-1 ring-inset ring-black/10 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.3)] hover:bg-[#f6f6f6]`}>
          <WhatsAppGlyph />{tx("Let's chat", 'მომწერე')}
        </a>)}
      {wrap(1,
        <BookButton className={`${shape} bg-[#111] text-white ring-1 ring-inset ring-white/15 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.5)] hover:bg-[#222]`}>
          <MeetGlyph />{tx('Book a call', 'შევხვდეთ')}
        </BookButton>)}
    </div>
  );
}

/* ── 2. Folding cards: a strip that bends away at the edges ──────────── */

export function FoldingCards({ items: base, label }: { items: { img: string; title: string; desc: string; tag: string }[]; label: string }) {
  const items = [...base, ...base, ...base];
  const strip = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    setReduce(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const el = strip.current;
    if (!el) return;
    // start on the middle card
    const mid = cards.current[Math.floor(items.length / 2)];
    if (mid) el.scrollLeft = mid.offsetLeft + mid.offsetWidth / 2 - el.clientWidth / 2;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const box = el.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      cards.current.forEach((c) => {
        if (!c) return;
        const r = c.getBoundingClientRect();
        const d = (r.left + r.width / 2 - cx) / (box.width / 2); // -1 … 1 across the strip
        const k = Math.max(-1.4, Math.min(1.4, d));
        const inner = c.firstElementChild as HTMLElement | null;
        if (!inner) return;
        inner.style.transform = `translateZ(${-Math.abs(k) * 220}px) rotateY(${-k * 52}deg) scale(${1 - Math.abs(k) * 0.08})`;
        inner.style.transformOrigin = k > 0 ? 'left center' : 'right center';
        inner.style.filter = `saturate(${1 - Math.abs(k) * 0.25}) brightness(${1 - Math.abs(k) * 0.08})`;
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { el.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, [items.length]);

  // Desktop: point to the left or right of the centre to glide there
  const glide = useRef(0);
  useEffect(() => {
    const el = strip.current;
    if (!el || reduce) return;
    let raf = 0;
    const step = () => { if (glide.current) el.scrollLeft += glide.current; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  return (
    <div
      className="relative"
      style={{ perspective: '1400px' }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        glide.current = Math.abs(x) > 0.22 ? x * 14 : 0;
      }}
      onPointerLeave={() => { glide.current = 0; }}
    >
      <div
        ref={strip}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory py-10 outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:shadow-[inset_0_0_0_2px_#ff4306]"
        style={{ transformStyle: 'preserve-3d', paddingInline: 'calc(50% - min(36vw, 160px))' }}
      >
        {items.map((s, i) => (
          <div key={`${s.title}-${i}`} ref={(n) => { cards.current[i] = n; }} aria-hidden={i < base.length || i >= base.length * 2 ? true : undefined} className="snap-center shrink-0 w-[72vw] max-w-[320px]" style={{ transformStyle: 'preserve-3d' }}>
            <article className="rounded-[18px] overflow-hidden bg-[#f2f2f2] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.35)] will-change-transform" style={{ transition: reduce ? undefined : 'filter .2s' }}>
              <img src={s.img} alt={s.title} loading="lazy" decoding="async" className="block w-full aspect-[4/5] object-cover" draggable={false} />
              <div className="p-5 bg-white">
                <div className="text-[12px] text-[#d93905]">{s.tag}</div>
                <h3 className="mt-1 text-[17px] text-[#111]" style={{ fontWeight: 500 }}>{s.title}</h3>
                <p className="mt-1 text-[14px] leading-[1.5] text-[#6e6e6e]">{s.desc}</p>
              </div>
            </article>
          </div>
        ))}
      </div>
    </div>
  );
}
