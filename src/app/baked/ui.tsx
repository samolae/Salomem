import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { m as motion, useInView, useReducedMotion } from 'motion/react';
import { IMG } from '../lib/cld';
import { LeaningPills } from './flourish';
import { useI18n } from './i18n';
import { OutArrow } from '../components/arrows';
import { EASE } from '../lib/motion';
import { roll, scrollSpeed } from '../lib/soft-scroll';

/* ── Tokens ───────────────────────────────────────────────────────── */
export const T = {
  font: '"Avenir Next Georgian", "Inter", system-ui, sans-serif',
  display: '"Loos Wide Black", "Avenir Next Georgian", system-ui, sans-serif',
  ink: '#111111',
  muted: '#6e6e6e',
  faint: '#9a9a9a',
  card: '#f2f2f2',
  line: '#e8e8e8',
  accent: '#ff4306',
};

/* ── Pills ────────────────────────────────────────────────────────── */
/** Same family as the Let's chat / Book a call pills: round, white with a hairline ring, black for the primary one */
export const pillCls = (active = false) =>
  `inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full text-[14px] leading-none whitespace-nowrap transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-px outline-none focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_#111] ${
    active
      ? 'bg-[#111] text-white ring-1 ring-inset ring-white/15 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.5)] hover:bg-[#222]'
      : 'bg-white/90 text-[#111] ring-1 ring-inset ring-black/10 shadow-[0_6px_18px_-10px_rgba(0,0,0,0.3)] hover:bg-[#f6f6f6] backdrop-blur-md'
  }`;

export const darkPillCls =
  'inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-[#111] text-white text-[15px] leading-none whitespace-nowrap ring-1 ring-inset ring-white/15 shadow-[0_8px_24px_-10px_rgba(0,0,0,0.5)] hover:bg-[#222] hover:-translate-y-px transition-[background-color,transform,box-shadow] duration-200 outline-none focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_#111]';

export function CtaLink({ to = '/contact', children }: { to?: string; children?: ReactNode }) {
  const { tx, to: lp } = useI18n();
  // The default call to action is the pair of leaning pills: WhatsApp and a booked call
  if (!children && to === '/contact') return <LeaningPills />;
  return (
    <Link to={lp(to)} className={darkPillCls} data-cta>
      {children ?? tx('Contact me', 'დამიკავშირდი')}
    </Link>
  );
}

/* ── A block that comes in with the scroll ────────────────────────────
   A tile is unrolled over the lower edge of the screen (lib/soft-scroll.ts);
   text (flat) rises and fades in. */
type RevealProps = { children: ReactNode; delay?: number; className?: string; flat?: boolean };
export function Reveal({ flat = false, ...rest }: RevealProps) {
  return flat ? <Rise {...rest} /> : <Rolled {...rest} />;
}

// before the first paint in a browser; the prerendered page needs neither
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
function Rolled({ children, className = '' }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useBeforePaint(() => (ref.current ? roll(ref.current) : undefined), []);
  return <div ref={ref} className={className}>{children}</div>;
}

function Rise({ children, delay = 0, className = '' }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  // the static page shows everything; only once the script runs do items
  // below the fold step back to rise in, so a failed download never hides content.
  // What is on the screen already stays as it is: it used to dim for a frame on every new page
  const [armed, setArmed] = useState<false | 'mouse' | 'finger'>(false);
  useEffect(() => {
    if (!ref.current || ref.current.getBoundingClientRect().top < window.innerHeight) return;
    setArmed(window.matchMedia('(hover: hover) and (pointer: fine)').matches ? 'mouse' : 'finger');
  }, []);
  // under a finger it starts just before it is seen and is there quickly, so a fast swipe never meets an empty place
  const finger = armed === 'finger';
  const seen = useInView(ref, { once: true, margin: finger ? '0px 0px 110px 0px' : '-40px' });
  return (
    <motion.div
      ref={ref}
      className={className}
      initial={false}
      animate={!armed || seen || reduce ? { opacity: 1, y: 0 } : { opacity: 0.001, y: finger ? 16 : 18 }}
      transition={{ duration: finger ? 0.6 : 0.7, ease: EASE, delay: finger ? 0 : delay }}
    >
      {children}
    </motion.div>
  );
}

/* ── A case title that opens line by line (.title-part, styles/index.css) ── */
export function TitlePart({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return <span className="title-part" style={{ ['--d' as string]: `${delay}s` }}><span>{children}</span></span>;
}

/* ── Centered page intro, the way the home intro reads ───────────── */
export function PageIntro({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <header className="px-5 pt-20 pb-12 sm:pt-40 sm:pb-20 flex flex-col items-center text-center">
      {icon && <div className="mb-6">{icon}</div>}
      <h1 className="text-[30px] sm:text-[44px] leading-[1.05] tracking-[-0.01em] text-[#111] max-w-[720px]" style={{ fontFamily: T.display, fontWeight: 900 }}>{title}<span className="text-[#ff4306]">.</span></h1>
      {children && <div className="mt-5 text-[15px] leading-[1.5] text-[#6e6e6e] max-w-[380px]">{children}</div>}
    </header>
  );
}

/* ── Caption under a work tile ────────────────────────────────────── */
export function Caption({ title, sub, tag }: { title: string; sub?: string; tag?: string }) {
  return (
    // on a phone the second line runs under the tag: beside it there was room for a word or two only
    <div className="pt-2 pb-5 px-0.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-[14px] leading-[1.4]">
      <div className="text-[#111] sm:truncate">{title}</div>
      <div className="text-[#d93905] whitespace-nowrap">{tag}</div>
      {sub && <div className="max-sm:col-span-2 min-w-0 text-[#6e6e6e]">{sub}</div>}
    </div>
  );
}

/* ── Image that fades in once loaded ──────────────────────────────── */
export function FadeImg({ src, alt = '', className = '', sizes = 'tileLarge', eager = false, contain = false }: {
  src: string; alt?: string; className?: string; sizes?: 'tile' | 'tileLarge' | 'wide' | 'caseMain'; eager?: boolean; contain?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      {...IMG[sizes](src)}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onLoad={() => setLoaded(true)}
      ref={(el) => { if (el?.complete && el.naturalWidth) setLoaded(true); }}
      data-loaded={loaded ? '' : undefined}
      className={`${className} ${contain ? 'object-contain' : 'object-cover'}`}
    />
  );
}

/* ── Lightbox: the open picture (lightbox.tsx) ───────────────────── */
export { Lightbox, type LightboxItem } from './lightbox';

/* ── Logo strip: grey tiles riding a wide curve ───────────────────────
   After baked.design: the cards sit on the inside of a large cylinder, so
   the ones at the edges swing towards you, and the band drifts left at
   45px a second (slower under the pointer). */
export function LogoStrip({ logos, paused }: { logos: { name: string; logo: string }[]; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // enough cards to wrap round the visible arc
  const row = logos.length >= 14 ? logos : [...logos, ...logos];

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-logo]'));
    let raf = 0, prev = performance.now(), H = 0, speed = 1, hover = false, inView = false;
    // drag to spin: the band follows the finger, then glides on with inertia
    let drag: { x: number; t: number; id: number } | null = null, vel = 0;
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const mobile = window.innerWidth < 760;
      const w = mobile ? 230 : 250, gap = 10, step = w + gap, n = mobile ? 900 : 1600;
      const T = cards.length * step;
      speed += ((hover ? 0.3 : 1) - speed) * (1 - 0.05 ** dt);
      if (!drag) {
        H += vel * dt;
        vel *= 0.04 ** dt;
        if (Math.abs(vel) < 2) vel = 0;
        if (!reduced && !pausedRef.current) H -= 45 * speed * dt;
        if (!reduced) H -= scrollSpeed() * 0.45 * (dt * 60); // scrolling turns the ring: on with the page, back when it goes up
      }
      for (let i = 0; i < cards.length; i++) {
        const pos = (((i * step + H) % T) + T) % T - T / 2;
        const a = pos / n;
        const c = cards[i];
        if (Math.abs(a) > 1.25) { c.style.visibility = 'hidden'; continue; }
        c.style.visibility = 'visible';
        const x = n * Math.sin(a), z = n * (1 - Math.cos(a));
        c.style.transform = `translate3d(${(x - w / 2).toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${(-a * 180 / Math.PI).toFixed(2)}deg)`;
      }
      if (inView && (drag || vel || (!reduced && !pausedRef.current))) raf = requestAnimationFrame(tick);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { x: e.clientX, t: performance.now(), id: e.pointerId }; vel = 0;
      el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; kick();
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now(), dx = e.clientX - drag.x, dt = Math.max(1, now - drag.t) / 1000;
      H += dx;
      vel = vel * 0.6 + (dx / dt) * 0.4;
      drag.x = e.clientX; drag.t = now; kick();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (performance.now() - drag.t > 80) vel = 0; // held still before letting go
      vel = Math.max(-3000, Math.min(3000, vel));
      drag = null; el.style.cursor = ''; kick();
    };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    const kick = () => { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) kick(); });
    io.observe(el);
    const on = () => { hover = true; }, off = () => { hover = false; };
    el.addEventListener('pointerenter', on); el.addEventListener('pointerleave', off);
    window.addEventListener('resize', kick);
    kick();
    return () => { cancelAnimationFrame(raf); io.disconnect(); el.removeEventListener('pointerenter', on); el.removeEventListener('pointerleave', off); window.removeEventListener('resize', kick);
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }, [row.length]);

  // a pause from the motion toggle still needs one frame to settle
  useEffect(() => { window.dispatchEvent(new Event('resize')); }, [paused]);

  return (
    <div ref={box} className="relative h-[150px] sm:h-[170px] overflow-hidden cursor-grab select-none" style={{ perspective: '1100px', touchAction: 'pan-y' }} role="list" aria-label="Clients">
      {row.map((c, i) => (
        <div
          key={i}
          data-logo=""
          role={i < logos.length ? 'listitem' : undefined}
          aria-hidden={i >= logos.length || undefined}
          className="absolute left-1/2 top-1/2 -mt-[60px] sm:-mt-[68px] h-[120px] w-[230px] sm:h-[136px] sm:w-[250px] rounded-md bg-[#f3f3f3] flex items-center justify-center gap-3 will-change-transform"
          style={{ visibility: 'hidden' }}
        >
          <img {...IMG.logo(c.logo)} alt="" width="40" height="40" loading="lazy" draggable={false} className="h-10 w-10 rounded-lg object-contain bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]" />
          <span className="text-[17px] text-[#111] tracking-[-0.01em]" style={{ fontWeight: 500 }}>{c.name}</span>
        </div>
      ))}
    </div>
  );
}

/* ── areuli.design: Salome's own brand, given its own stage ──────── */
export function AreuliBlock({ compact = false }: { compact?: boolean }) {
  const { tx } = useI18n();
  return (
    <a
      href="https://www.instagram.com/areuli.design/"
      target="_blank"
      rel="noopener noreferrer"
      className={`group grid ${compact ? 'grid-cols-[112px_1fr] sm:grid-cols-[150px_1fr]' : 'grid-cols-1 md:grid-cols-2'} overflow-hidden rounded-md bg-[#111] text-white outline-none focus-visible:shadow-[0_0_0_3px_#ff4306]`}
    >
      <div className="relative overflow-hidden">
        {/* light WebP copies (scripts/media.py); the compact card crops a square
            into a tall box, so it asks for its height (~210px), not its width */}
        <img src="/areuli.jpg" alt="areuli.design" loading={compact ? 'eager' : 'lazy'} decoding="async" width="960" height="960"
          sizes={compact ? '210px' : '(min-width: 768px) 50vw, 100vw'}
          className="block w-full h-full object-cover zoom" />
      </div>
      <div className={`flex flex-col justify-center ${compact ? 'p-5 sm:p-6' : 'p-8 sm:p-14'}`}>
        <div className="text-[13px] text-[#ff8a5c] mb-3">{tx('My brand', 'ჩემი ბრენდი')}</div>
        <div className={`${compact ? 'text-[24px] sm:text-[30px]' : 'text-[36px] sm:text-[56px]'} leading-[0.95] tracking-[-0.01em]`} style={{ fontFamily: T.display, fontWeight: 900 }}>
          areuli<span className="text-[#ff4306]">.</span>design
        </div>
        <p className={`${compact ? 'mt-3 text-[14px]' : 'mt-5 text-[16px]'} leading-[1.5] text-white/70 max-w-[380px]`}>
          {tx('Brand identities. Digital design. Visual experiments.', 'ბრენდის იდენტობები. ციფრული დიზაინი. ვიზუალური ექსპერიმენტები.')}
        </p>
        <span className={`${compact ? 'mt-4' : 'mt-8'} inline-flex w-fit items-center gap-2 h-11 pl-5 pr-[18px] rounded-full bg-[#d93905] text-white text-[15px] leading-none transition-colors group-hover:bg-[#c23304]`}>
          {tx('Follow on Instagram', 'გამოიწერე Instagram-ზე')} <OutArrow />
        </span>
      </div>
    </a>
  );
}
