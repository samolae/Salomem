import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, m as motion, useReducedMotion } from 'motion/react';
import { ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, Copy, Globe, Instagram, Linkedin, MessageSquare, House, FolderOpen, Sparkles, Mail, X } from 'lucide-react';
import { useRef } from 'react';
import { T, pillCls, darkPillCls } from './ui';
import { EMAIL } from './content';
import { useI18n } from './i18n';
import { BookingProvider } from './booking';
import { LeaningPills } from './flourish';
import { SwingingBadge } from './badge';
import { ContactSticker } from './contact-sticker';
import { EdgeTab } from './edge-tab';
import { OutArrow } from '../components/arrows';
import { softScroll } from '../lib/soft-scroll';
import { SPRING } from '../lib/motion';

/* ── Reduced motion, for everything on the page that moves by itself ── */
const PauseCtx = createContext<{ paused: boolean }>({ paused: false });
export const useMotionPause = () => useContext(PauseCtx);

/* Put away for now, at Salome's wish: the WhatsApp tab on the edge does their job. true brings each one back. */
const STICKER = false; // the round "lets_work_together" sticker at the bottom right
const END_CTA = false; // the "Let's chat" and "Book a call" pair that comes up at the end of a page

const NAV = [
  { label: 'work', ka: 'ნამუშევრები', to: '/work' },
  { label: 'services', ka: 'სერვისები', to: '/services' },
];

const ACTIVE = { background: '#ececec' };
/** Case studies live under UX/UI */
const isActive = (bare: string, to: string) => bare === to || (to === '/work' && (bare.startsWith('/work/') || bare.startsWith('/projects/')));

/** EN / ქა switch, to the same page in the other language */
const GEORGIAN_LIVE = false; // the /ka pages are ready but not published yet

function LangSwitch() {
  const { ka, other } = useI18n();
  if (!GEORGIAN_LIVE) return null;
  return (
    <Link to={other} hrefLang={ka ? 'en' : 'ka'} lang={ka ? 'en' : 'ka'} className={pillCls(false)} aria-label={ka ? 'English version' : 'ქართული ვერსია'}>
      {ka ? 'EN' : 'ქა'}
    </Link>
  );
}

function TopNav() {
  const { pathname } = useLocation();
  const { tx, to, bare } = useI18n();
  return (
    <nav aria-label={tx('Primary', 'მთავარი ნავიგაცია')} className="fixed inset-x-0 top-0 z-[70] pointer-events-none">
      <div className="flex items-start justify-between p-1.5 sm:p-2">
        <Link to={to('/')} className={`${pillCls(false)} pointer-events-auto`} style={{ fontWeight: 500 }}>
          samole.ge
        </Link>

        {/* Desktop pills */}
        <div className="hidden sm:flex items-center gap-1 pointer-events-auto">
          {NAV.map((n) => (
            <Link key={n.to} to={to(n.to)} aria-current={isActive(bare, n.to) ? 'page' : undefined} className={pillCls(false)}
              style={isActive(bare, n.to) ? ACTIVE : undefined}>
              {tx(n.label, n.ka)}
            </Link>
          ))}
          <LangSwitch />
          <Link to={to('/contact')} className={pillCls(false)}>{tx('contact me', 'კონტაქტი')}</Link>
        </div>

        {/* Mobile: navigation lives in the dock at the bottom */}
        <div className="sm:hidden pointer-events-auto flex gap-1"><LangSwitch /></div>
      </div>
    </nav>
  );
}

/* ── Mobile dock: icons swell toward the finger, the nearest most ──── */

const DOCK = [
  { label: 'home', ka: 'მთავარი', to: '/', Icon: House },
  { label: 'work', ka: 'ნამუშევრები', to: '/work', Icon: FolderOpen },
  { label: 'services', ka: 'სერვისები', to: '/services', Icon: Sparkles },
  { label: 'contact', ka: 'კონტაქტი', to: '/contact', Icon: Mail },
];
const MAGNIFY = 1.32, LIFT = 8, REACH = 2;

function MobileDock() {
  const { tx, to, bare } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const bar = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState<number | null>(null); // finger x inside the dock
  const moved = useRef(false);
  // the last icon does not leave the page: the dock itself becomes the contact menu
  const [open, setOpen] = useState<null | 'menu' | 'social'>(null);
  const ITEM = 64;
  const LAST = DOCK.length - 1;

  useEffect(() => { setOpen(null); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const near = (x: number | null) => (x == null ? -1 : Math.max(0, Math.min(DOCK.length - 1, Math.floor((x - 8) / ITEM))));
  const local = (e: React.PointerEvent) => e.clientX - (bar.current?.getBoundingClientRect().left ?? 0);
  const hovered = near(px);
  const activeIdx = DOCK.findIndex((d) => (d.to === '/' ? bare === '/' : isActive(bare, d.to)));
  const spring = reduce ? { duration: 0 } : SPRING.snap;
  const fade = reduce ? { duration: 0 } : { duration: 0.18, delay: 0.06 };

  return (
    <nav aria-label={tx('Primary', 'მთავარი ნავიგაცია')} className="sm:hidden fixed inset-x-0 bottom-0 z-[75] flex justify-center pointer-events-none"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}>
      {/* a tap anywhere else folds the menu back into the dock */}
      {open && <div className="fixed inset-0 pointer-events-auto" aria-hidden onClick={() => setOpen(null)} />}
      <motion.div
        ref={bar}
        layout
        transition={spring}
        className="pointer-events-auto relative overflow-hidden bg-[#1c1c1c] border border-white/[0.06] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]"
        style={{ borderRadius: open ? 24 : 26, width: open ? 'min(340px, calc(100vw - 24px))' : undefined, touchAction: open ? 'auto' : 'none' }}
        onPointerDown={open ? undefined : (e) => { moved.current = false; setPx(local(e)); }}
        onPointerMove={open ? undefined : (e) => { if (e.pointerType === 'mouse' || e.buttons) { if (px != null && Math.abs(local(e) - px) > 4) moved.current = true; setPx(local(e)); } }}
        onPointerUp={open ? undefined : (e) => {
          const i = near(local(e));
          if (moved.current && i >= 0) { if (i === LAST) setOpen('menu'); else navigate(to(DOCK[i].to)); }
          setPx(null);
        }}
        onPointerLeave={() => setPx(null)}
        onPointerCancel={() => setPx(null)}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.div key={open} layout="position"
              initial={{ opacity: 0, filter: 'blur(6px)', y: 8 }} animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }} exit={{ opacity: 0, filter: 'blur(6px)', y: 8 }}
              transition={fade} className="p-2">
              <DockMenu level={open} setLevel={setOpen} />
            </motion.div>
          ) : (
            <motion.div key="row" layout="position"
              initial={{ opacity: 0, filter: 'blur(6px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(6px)' }}
              transition={fade} className="flex items-end px-2 h-[64px]">
              {DOCK.map((d, i) => {
                const center = 8 + i * ITEM + ITEM / 2;
                const t = px == null ? 0 : Math.max(0, 1 - Math.abs(px - center) / (ITEM * REACH));
                const k = t * t * (3 - 2 * t); // smooth falloff
                const active = i === activeIdx;
                const inner = (
                  <>
                    {i === hovered && px != null && (
                      <span className="absolute -top-9 whitespace-nowrap rounded-full bg-white px-3 py-1 text-[12px] text-[#111] shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
                        {tx(d.label, d.ka)}
                      </span>
                    )}
                    <d.Icon
                      size={24}
                      strokeWidth={1.75}
                      className={`transition-[transform,color] duration-150 ease-out ${active || i === hovered ? 'text-white' : 'text-[#8b8b8b]'}`}
                      style={{ transform: `translateY(${-LIFT * k}px) scale(${1 + (MAGNIFY - 1) * k})`, transformOrigin: 'bottom center' }}
                    />
                    <span className={`mt-1.5 h-1 w-1 rounded-full ${active ? 'bg-white/70' : 'bg-transparent'}`} />
                  </>
                );
                const cls = 'relative flex flex-col items-center justify-center outline-none focus-visible:[&>svg]:text-white';
                return i === LAST ? (
                  <button key={d.to} type="button" aria-label={tx(d.label, d.ka)} aria-haspopup="menu" aria-expanded={false}
                    onClick={() => { if (!moved.current) setOpen('menu'); }} className={cls} style={{ width: ITEM, height: 64 }}>
                    {inner}
                  </button>
                ) : (
                  <Link key={d.to} to={to(d.to)} aria-label={tx(d.label, d.ka)} aria-current={active ? 'page' : undefined}
                    onClick={(e) => { if (moved.current) e.preventDefault(); }} className={cls} style={{ width: ITEM, height: 64 }}>
                    {inner}
                  </Link>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </nav>
  );
}

/* the contact menu the dock grows into: rows, and socials one level deeper */
const SOCIAL = [
  { l: 'LinkedIn', href: 'https://www.linkedin.com/in/samole/', Icon: Linkedin },
  { l: 'Behance', href: 'https://www.behance.net/samole', Icon: Globe },
  { l: 'Instagram', href: 'https://www.instagram.com/areuli.design/', Icon: Instagram },
];

function DockMenu({ level, setLevel }: { level: 'menu' | 'social'; setLevel: (l: null | 'menu' | 'social') => void }) {
  const { tx, to } = useI18n();
  const [copied, setCopied] = useState(false);
  const row = 'flex w-full items-center gap-3 h-12 px-3 rounded-[16px] text-left text-[15px] text-white active:bg-white/10 hover:bg-white/[0.06] outline-none focus-visible:bg-white/10 transition-colors';
  const icon = 'shrink-0 text-[#8b8b8b]';
  const copy = async () => {
    try { await navigator.clipboard.writeText(EMAIL); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { window.location.href = `mailto:${EMAIL}`; }
  };

  if (level === 'social') {
    return (
      <div role="menu" aria-label={tx('Socials', 'სოციალური ქსელები')}>
        <button type="button" role="menuitem" onClick={() => setLevel('menu')} className={`${row} text-[#b5b5b5]`}>
          <ChevronLeft size={18} className={icon} /> {tx('Back', 'უკან')}
        </button>
        {SOCIAL.map((x) => (
          <a key={x.l} role="menuitem" href={x.href} target="_blank" rel="noopener noreferrer" className={row}>
            <x.Icon size={18} strokeWidth={1.75} className={icon} /> {x.l}
            <ArrowUpRight size={15} className="ml-auto text-[#6f6f6f]" />
          </a>
        ))}
      </div>
    );
  }
  return (
    <div role="menu" aria-label={tx('Contact', 'კონტაქტი')}>
      <div className="flex items-center justify-between h-10 pl-3 pr-1 text-[12px] uppercase tracking-[0.08em] text-[#8b8b8b]">
        {tx('Contact', 'კონტაქტი')}
        <button type="button" onClick={() => setLevel(null)} aria-label={tx('Close', 'დახურვა')} className="grid place-items-center h-9 w-9 rounded-full text-[#b5b5b5] hover:bg-white/10 outline-none focus-visible:bg-white/10">
          <X size={18} />
        </button>
      </div>
      <Link role="menuitem" to={to('/contact')} className={row}>
        <MessageSquare size={18} strokeWidth={1.75} className={icon} /> {tx('Write to me', 'მომწერე')}
        <ChevronRight size={16} className="ml-auto text-[#6f6f6f]" />
      </Link>
      <a role="menuitem" href={`mailto:${EMAIL}`} className={row}>
        <Mail size={18} strokeWidth={1.75} className={icon} /> <span className="truncate">{EMAIL}</span>
      </a>
      <button type="button" role="menuitem" onClick={copy} className={row}>
        <Copy size={18} strokeWidth={1.75} className={icon} /> {copied ? tx('Copied', 'დაკოპირდა') : tx('Copy email', 'იმეილის კოპირება')}
      </button>
      <button type="button" role="menuitem" onClick={() => setLevel('social')} className={row}>
        <Globe size={18} strokeWidth={1.75} className={icon} /> {tx('Socials', 'სოციალური ქსელები')}
        <ChevronRight size={16} className="ml-auto text-[#6f6f6f]" />
      </button>
    </div>
  );
}

function FloatingCta() {
  const { pathname } = useLocation();
  const { tx, to, bare } = useI18n();
  const [show, setShow] = useState(false);
  // Only one "Contact me" on screen: the floating one steps aside whenever
  // a CTA in the page itself is visible
  useEffect(() => {
    let pastHero = false;
    const visible = new Set<Element>();
    const update = () => setShow(pastHero && visible.size === 0);
    // it never sits over the work: it only comes up at the end of a page
    const onScroll = () => { pastHero = window.scrollY + window.innerHeight > document.documentElement.scrollHeight - window.innerHeight * 1.2; update(); };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
      update();
    });
    const watch = () => document.querySelectorAll('main [data-cta]').forEach((el) => io.observe(el));
    watch();
    const t = setTimeout(watch, 800);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(t); io.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, [pathname]);
  if (bare === '/contact') return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
          transition={SPRING.snap}
          className="hidden sm:block fixed bottom-4 left-1/2 -translate-x-1/2 z-[65]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <LeaningPills size="sm" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function BackToTop() {
  const { tx } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > window.innerHeight * 1.5);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
          }}
          aria-label={tx('Back to top', 'ზემოთ დაბრუნება')}
          className="fixed bottom-[96px] sm:bottom-4 left-4 z-[65] h-11 w-11 rounded-full bg-white text-[#111] border border-[#ececec] shadow-[0_8px_24px_rgba(0,0,0,0.12)] hidden sm:flex items-center justify-center hover:bg-[#ffe7de] hover:text-[#b52f03] transition-colors outline-none focus-visible:shadow-[0_0_0_2px_#ff4306]"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <ArrowUp size={18} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function Footer({ footRef }: { footRef?: React.Ref<HTMLElement> }) {
  const { tx, to } = useI18n();
  const groups = [
    { title: tx('Work', 'ნამუშევრები'), links: [
      { l: tx('All work', 'ყველა ნამუშევარი'), to: '/work' },
      { l: tx('UX/UI Design', 'UX/UI დიზაინი'), to: '/work/case-studies?tag=UX%2FUI' },
      { l: tx('Branding', 'ბრენდინგი'), to: '/work/case-studies?tag=Branding' },
      { l: tx('Case Studies', 'ქეისები'), to: '/work/case-studies' },
      { l: tx('Social Media Ads', 'სოც. მედიის რეკლამა'), to: '/work/social-media-ads' },
      { l: tx('Social Media Motion', 'სოც. მედიის მოუშენი'), to: '/work/social-media-motion' },
    ] },
    { title: tx('Studio', 'სტუდია'), links: [
      { l: tx('Services', 'სერვისები'), to: '/services' },
      { l: tx('Contact', 'კონტაქტი'), to: '/contact' },
      { l: tx('Home', 'მთავარი'), to: '/' },
    ] },
  ];
  const ext = [
    { l: 'LinkedIn', href: 'https://www.linkedin.com/in/samole/' },
    { l: 'Behance', href: 'https://www.behance.net/samole' },
    { l: 'Upwork', href: 'https://www.upwork.com/freelancers/~0163986e2d8967d783' },
  ];
  return (
    <footer ref={footRef} className="baked-foot bg-[#111] text-white px-5 sm:px-8 pt-20 sm:pt-24 pb-28 text-[14px]">
      <a href={`mailto:${EMAIL}`} className="group mb-14 sm:mb-20 flex items-center gap-3 sm:gap-4 w-fit text-[28px] sm:text-[52px] leading-none tracking-[-0.01em] text-white hover:text-[#ff4306] transition-colors" style={{ fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace', fontWeight: 600 }}>
        {tx('lets_work_together', 'ვითანამშრომლოთ')}
        <span className="h-3.5 w-3.5 sm:h-5 sm:w-5 rounded-full bg-[#ff4306] transition-transform group-hover:scale-125" aria-hidden />
      </a>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-8 max-w-6xl">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="text-white/45 mb-3">{g.title}</div>
            <ul className="space-y-1.5">
              {g.links.map((x) => <li key={x.to}><Link to={to(x.to)} className="text-white hover:text-[#ff4306] transition-colors">{x.l}</Link></li>)}
            </ul>
          </div>
        ))}
        <div>
          <div className="text-white/45 mb-3">{tx('Elsewhere', 'სხვაგან')}</div>
          <ul className="space-y-1.5">
            {ext.map((x) => <li key={x.l}><a href={x.href} target="_blank" rel="noopener noreferrer" className="text-white hover:text-[#ff4306] transition-colors">{x.l}<OutArrow className="ml-[0.4em]" /></a></li>)}
          </ul>
        </div>
        <div>
          <div className="text-white/45 mb-3">{tx('My brand', 'ჩემი ბრენდი')}</div>
          <a href="https://www.instagram.com/areuli.design/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-white hover:text-[#ff4306] transition-colors">
            <img src="/favicon-48.png" alt="" width="20" height="20" className="h-5 w-5 rounded" />
            <span>areuli.design<OutArrow className="ml-[0.4em]" /></span>
          </a>
        </div>
        <div className="col-span-2 sm:col-span-1 min-w-0">
          <div className="text-white/45 mb-3">{tx('Say hello', 'მომწერე')}</div>
          {/* the address stays whole: its own row on a phone, never split mid-word */}
          <a href={`mailto:${EMAIL}`} className="text-white hover:text-[#ff4306] transition-colors whitespace-nowrap">{EMAIL}</a>
          <div className="text-white/55 mt-1.5">{tx('Georgia', 'საქართველო')}</div>
        </div>
      </div>
      <div className="mt-16 pl-16 sm:pl-0 flex flex-wrap justify-between gap-2 text-white/45 text-[13px]">
        <span>{tx('Designed and developed by Salome Mosiava', 'დიზაინი და დეველოპმენტი: სალომე მოსიავა')}</span>
        <span>© 2026</span>
      </div>
    </footer>
  );
}

/** Light shell for the redesigned pages: corner pills, floating CTA, footer */
export function BakedShell({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const { lang } = useI18n();
  const footRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [footH, setFootH] = useState(0);
  const [reveal, setReveal] = useState(false);
  // only slide the page off the contact section when it fits on screen
  useEffect(() => {
    const f = footRef.current;
    if (!f) return;
    const measure = () => { const h = f.offsetHeight; setFootH(h); setReveal(h < window.innerHeight - 40); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(f);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => softScroll(), []);
  // Text on the site is not for copying; form fields still work as usual
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"]');
    const block = (e: Event) => { if (!isField(e.target)) e.preventDefault(); };
    document.addEventListener('copy', block);
    document.addEventListener('cut', block);
    document.addEventListener('dragstart', block);
    return () => {
      document.removeEventListener('copy', block);
      document.removeEventListener('cut', block);
      document.removeEventListener('dragstart', block);
    };
  }, []);
  // Honour the system setting as the starting point
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
  }, []);

  return (
    <PauseCtx.Provider value={{ paused }}>
      <BookingProvider>
      <div lang={lang} className="baked min-h-screen bg-white text-[#111] antialiased" style={{ fontFamily: T.font, colorScheme: 'light' }}>
        <TopNav />
        {/* the page lifts off the contact section, which waits underneath */}
        <div ref={pageRef} className="relative z-[1] bg-white rounded-b-[28px] sm:rounded-b-[44px]">
          <main id="main-content" tabIndex={-1} className="outline-none">
            {children}
          </main>
          <SwingingBadge />
          {/* room at the end so the phone dock never sits on the last captions */}
          <div className="h-28 sm:h-16" />
          {STICKER && <ContactSticker />}
        </div>
        {reveal && <div aria-hidden style={{ height: footH }} />}
        <div className={reveal ? 'fixed inset-x-0 bottom-0 z-0' : ''}>
          <Footer footRef={footRef} />
        </div>
        {END_CTA && <FloatingCta />}
        <EdgeTab page={pageRef} />
        <MobileDock />
        <BackToTop />
        <style dangerouslySetInnerHTML={{ __html: `
          @font-face { font-family: 'Avenir Next Georgian'; src: url('/fonts/avenir-next-georgian-regular-v2.woff2') format('woff2'); font-weight: 100 700; font-style: normal; font-display: swap; }
          @font-face { font-family: 'Loos Wide Black'; src: url('/fonts/loos-wide-black-v3.woff2') format('woff2'); font-weight: 800 900; font-style: normal; font-display: swap; }
          html:has(.baked), html:has(.baked) body { background: #111; color-scheme: light; }
          .baked ::selection { background: #ff4306; color: #fff; }
          .baked { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
          .baked input, .baked textarea, .baked select { -webkit-user-select: text; user-select: text; }
          .baked img, .baked video { -webkit-user-drag: none; }
          @keyframes baked-marquee { to { transform: translateX(-50%); } }
          .baked-marquee { animation: baked-marquee 60s linear infinite; }
          @keyframes baked-up { to { transform: translateY(-50%); } }
          @keyframes baked-down { from { transform: translateY(-50%); } to { transform: translateY(0); } }
          .baked-col-up { animation: baked-up var(--dur, 60s) linear infinite; }
          .baked-col-down { animation: baked-down var(--dur, 60s) linear infinite; }
          @media (prefers-reduced-motion: reduce) {
            .baked-marquee, .baked-col-up, .baked-col-down { animation: none; }
          }
        ` }} />
      </div>
      </BookingProvider>
    </PauseCtx.Provider>
  );
}
