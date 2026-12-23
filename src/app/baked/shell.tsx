import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Outlet, useBlocker, useLocation, useNavigate, useNavigation, useNavigationType } from 'react-router';
import { fetchPage } from '../case-routes';
import { AnimatePresence, m as motion, useReducedMotion } from 'motion/react';
import { ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, MessageSquare, House, FolderOpen, Sparkles, Mail, X } from 'lucide-react';
import { useRef } from 'react';
import { T, pillCls } from './ui';
import { fetchParts } from './parts';
import { EMAIL } from './content';
import { langOf, useI18n } from './i18n';
import { BookingProvider } from './booking';
import { LeaningPills, WA_URL, WhatsAppGlyph } from './flourish';
import { SwingingBadge } from './badge';
import { ContactSticker } from './contact-sticker';
import { EdgeTab } from './edge-tab';
import { OutArrow } from '../components/arrows';
import { softScroll } from '../lib/soft-scroll';
import { usePullDown } from '../lib/pull-down';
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
    // on a phone the bar at the bottom does all of this, and the page has the whole screen
    <nav aria-label={tx('Primary', 'მთავარი ნავიგაცია')} className={`${GEORGIAN_LIVE ? '' : 'hidden sm:block'} fixed inset-x-0 top-0 z-[70] pointer-events-none`}>
      <div className="flex items-start justify-between p-1.5 sm:p-2">
        <Link to={to('/')} className={`${pillCls(false)} max-sm:invisible pointer-events-auto`} style={{ fontWeight: 500 }}>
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

/* ── How deep a page lies: 0 for the tabs of the bar, then the galleries, then the cases ── */

const depth = (bare: string) => (bare.startsWith('/projects/') ? 2 : bare.startsWith('/work/') ? 1 : 0);
let stepsBack = false; // the page that comes next was asked for with our own back button
let fadeThen = (go: () => void) => go(); // the open page fades first, on a phone (SiteShell)
const LEAVE = 110; // ms the old page takes to fade
/** where the visitor is going while the old page still fades */
const Going = createContext<string | null>(null);

/** On a phone, one level down: the way back, where every app has it. It steps aside while the page is read on */
function BackButton() {
  const { tx, to, bare } = useI18n();
  const navigate = useNavigate();
  const [away, setAway] = useState(false);
  const inner = depth(bare) > 0;
  useEffect(() => {
    setAway(false);
    if (!inner) return;
    let from = window.scrollY, down = false;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > from === down) { if (Math.abs(y - from) > 28) { setAway(down && y > 90); from = y; } } else { down = y > from; from = y; }
      if (y < 60) setAway(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [bare, inner]);
  if (!inner) return null;
  const back = () => {
    stepsBack = true;
    // from a link in a post there is nothing behind: then it goes up to the work
    if ((window.history.state as { idx?: number } | null)?.idx) fadeThen(() => navigate(-1)); else navigate(to('/work'));
  };
  return (
    <button type="button" onClick={back} aria-label={tx('Back', 'უკან')} tabIndex={away ? -1 : 0}
      className={`${pillCls(false)} sm:hidden !fixed left-2 z-[70] h-11 w-11 !px-0 ${away ? 'pointer-events-none -translate-y-16 opacity-0' : ''}`}
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)', background: '#fff', backdropFilter: 'none', transition: 'translate 0.6s var(--soft), opacity 0.25s ease-out, transform 0.4s var(--soft)' }}>
      <ChevronLeft size={22} strokeWidth={1.75} className="-ml-0.5" />
    </button>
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
  const { tx, to, bare: here } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // the icon that was tapped lights up at once, also while its page is still on the way
  const fading = useContext(Going);
  const going = useNavigation().location?.pathname ?? fading;
  const bare = going ? (langOf(going) === 'ka' ? going.replace(/^\/ka/, '') || '/' : going) : here;
  const reduce = useReducedMotion();
  const bar = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState<number | null>(null); // finger x inside the dock
  const moved = useRef(false);
  const from = useRef(0);
  // the menu listens from the next touch on: the end of the tap that opened it would otherwise press whatever has just appeared under the finger
  const deaf = useRef(false);
  const unfold = () => { deaf.current = true; setOpen(true); };
  /** a tab: it comes back where it was left, and the one that is open already goes to its top */
  const tab = (i: number) => {
    const path = to(DOCK[i].to);
    if (pathname === path) window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
    else navigate(path, { state: { tab: true } });
  };
  // the last icon does not leave the page: the dock itself becomes the contact menu
  const [open, setOpen] = useState(false);
  usePullDown(bar, () => setOpen(false), open);
  // the WhatsApp tab at the edge steps in while the menu, which has it too, is open (edge-tab.tsx)
  useEffect(() => { window.dispatchEvent(new CustomEvent('samole:contact', { detail: open })); }, [open]);
  const ITEM = 64;
  const LAST = DOCK.length - 1;

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = () => { deaf.current = false; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown, true); };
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
      {open && <div className="fixed inset-0 pointer-events-auto" aria-hidden onClick={() => { if (!deaf.current) setOpen(false); }} />}
      <motion.div
        ref={bar}
        layout
        // measured only when it opens or folds: on every new page it used to take the jump to the top for a move of its own, and flew in from below the screen
        layoutDependency={open}
        transition={spring}
        className="pointer-events-auto relative overflow-hidden bg-[#1c1c1c] border border-white/[0.06] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]"
        style={{ borderRadius: open ? 24 : 26, width: open ? 'min(320px, calc(100vw - 24px))' : undefined, touchAction: 'none' }}
        onPointerDown={open ? undefined : (e) => { moved.current = false; from.current = local(e); setPx(from.current); }}
        onPointerMove={open ? undefined : (e) => { if (e.pointerType === 'mouse' || e.buttons) { if (px != null && Math.abs(local(e) - from.current) > (e.pointerType === 'mouse' ? 4 : 14)) moved.current = true; setPx(local(e)); } }}
        onPointerUp={open ? undefined : (e) => {
          const i = near(local(e));
          if (moved.current && i >= 0) { if (i === LAST) unfold(); else tab(i); }
          setPx(null);
        }}
        onPointerLeave={() => setPx(null)}
        onClickCapture={open ? (e) => { if (deaf.current && e.detail) { e.preventDefault(); e.stopPropagation(); } } : undefined}
        onPointerCancel={() => setPx(null)}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {open ? (
            <motion.div key="menu" layout="position" layoutDependency={open}
              initial={{ opacity: 0, filter: 'blur(6px)', y: 8 }} animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }} exit={{ opacity: 0, filter: 'blur(6px)', y: 8 }}
              transition={fade} className="p-2">
              <DockMenu close={() => setOpen(false)} />
            </motion.div>
          ) : (
            <motion.div key="row" layout="position" layoutDependency={open}
              initial={{ opacity: 0, filter: 'blur(6px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, filter: 'blur(6px)' }}
              transition={fade} className="relative flex items-end px-2 h-[64px]">
              {/* one dot for all: it glides to the icon that is open */}
              <span aria-hidden className="absolute left-0 h-1 w-1 rounded-full bg-white/70"
                style={{ bottom: 14, transform: `translateX(${8 + ITEM * Math.max(0, activeIdx) + ITEM / 2 - 2}px)`, opacity: activeIdx < 0 ? 0 : 1, transition: 'transform 0.65s var(--soft), opacity 0.2s' }} />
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
                      className={active || i === hovered ? 'text-white' : 'text-[#8b8b8b]'}
                      style={{ transition: `transform ${px == null ? '0.6s var(--soft)' : '0.15s ease-out'}, color 0.25s`, transform: `translateY(${-LIFT * k}px) scale(${1 + (MAGNIFY - 1) * k})`, transformOrigin: 'bottom center' }}
                    />
                    <span className="mt-1.5 h-1 w-1" />
                  </>
                );
                const cls = 'relative flex flex-col items-center justify-center outline-none focus-visible:[&>svg]:text-white';
                return i === LAST ? (
                  <button key={d.to} type="button" aria-label={tx(d.label, d.ka)} aria-haspopup="menu" aria-expanded={false}
                    onClick={() => { if (!moved.current) unfold(); }} className={cls} style={{ width: ITEM, height: 64 }}>
                    {inner}
                  </button>
                ) : (
                  <Link key={d.to} to={to(d.to)} aria-label={tx(d.label, d.ka)} aria-current={active ? 'page' : undefined}
                    onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (!moved.current) tab(i); }} className={cls} style={{ width: ITEM, height: 64 }}>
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

/* the contact menu the dock grows into: the three quickest ways to write */
function DockMenu({ close }: { close: () => void }) {
  const { tx, to } = useI18n();
  const row = 'flex w-full items-center gap-3 h-[52px] px-3 rounded-[16px] text-left text-[16px] text-white active:bg-white/10 hover:bg-white/[0.06] outline-none focus-visible:bg-white/10 transition-colors';
  const icon = 'grid w-6 shrink-0 place-items-center text-[#b5b5b5]';
  return (
    <div role="menu" aria-label={tx('Contact', 'კონტაქტი')}>
      <div className="flex items-center justify-between h-11 pl-3 text-[14px] text-[#9a9a9a]">
        {tx('Contact', 'კონტაქტი')}
        <button type="button" onClick={close} aria-label={tx('Close', 'დახურვა')} className="grid place-items-center h-11 w-11 rounded-full text-[#b5b5b5] hover:bg-white/10 outline-none focus-visible:bg-white/10">
          <X size={18} />
        </button>
      </div>
      <a role="menuitem" href={`mailto:${EMAIL}`} onClick={close} className={`${row} row-in`} style={{ ['--i' as string]: 0 }}>
        <span className={icon}><img src="/logos/gmail.svg" alt="" width="22" height="17" className="h-[17px] w-[22px] max-w-none" /></span> {tx('Email', 'იმეილი')}
        <ArrowUpRight size={16} className="ml-auto text-[#6f6f6f]" />
      </a>
      <a role="menuitem" href={WA_URL} target="_blank" rel="noopener noreferrer" onClick={close} className={`${row} row-in`} style={{ ['--i' as string]: 1 }}>
        <span className={icon}><WhatsAppGlyph size={21} /></span> WhatsApp
        <ArrowUpRight size={16} className="ml-auto text-[#6f6f6f]" />
      </a>
      <Link role="menuitem" to={to('/contact')} onClick={close} className={`${row} row-in`} style={{ ['--i' as string]: 2 }}>
        <span className={icon}><MessageSquare size={20} strokeWidth={1.75} /></span> {tx('Contact page', 'კონტაქტის გვერდი')}
        <ChevronRight size={16} className="ml-auto text-[#6f6f6f]" />
      </Link>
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
  const link = 'text-white hover:text-[#ff4306] transition-colors max-sm:flex max-sm:items-center max-sm:min-h-10';
  const head = 'text-white/45 mb-1 sm:mb-3';
  const list = 'sm:space-y-1.5';
  return (
    // a phone gets the address, the work and the profiles; home, services and contact are in the bar right under it
    <footer ref={footRef} className="baked-foot bg-[#111] text-white px-5 sm:px-8 pt-14 sm:pt-24 pb-[calc(env(safe-area-inset-bottom,0px)+104px)] sm:pb-28 text-[15px] sm:text-[14px]">
      <a href={`mailto:${EMAIL}`} className="group sm:mb-20 flex items-center gap-[0.36em] sm:gap-4 w-fit text-[min(28px,7.2vw)] sm:text-[52px] leading-none tracking-[-0.01em] text-white hover:text-[#ff4306] transition-colors" style={{ fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace', fontWeight: 600 }}>
        {tx('lets_work_together', 'ვითანამშრომლოთ')}
        <span className="h-3.5 w-3.5 sm:h-5 sm:w-5 rounded-full bg-[#ff4306] transition-transform group-hover:scale-125" aria-hidden />
      </a>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-x-6 sm:gap-8 max-w-6xl">
        {groups.map((g, i) => (
          <div key={g.title} className={i ? 'hidden sm:block' : 'row-span-2 sm:row-span-1'}>
            <div className={head}>{g.title}</div>
            <ul className={list}>
              {g.links.map((x) => <li key={x.to}><Link to={to(x.to)} className={link}>{x.l}</Link></li>)}
            </ul>
          </div>
        ))}
        <div>
          <div className={head}>{tx('Elsewhere', 'სხვაგან')}</div>
          <ul className={list}>
            {ext.map((x) => <li key={x.l}><a href={x.href} target="_blank" rel="noopener noreferrer" className={link}>{x.l}<OutArrow className="ml-[0.4em]" /></a></li>)}
          </ul>
        </div>
        <div className="max-sm:mt-5">
          <div className={head}>{tx('My brand', 'ჩემი ბრენდი')}</div>
          <a href="https://www.instagram.com/areuli.design/" target="_blank" rel="noopener noreferrer" className="inline-flex max-sm:min-h-10 items-center gap-2 text-white hover:text-[#ff4306] transition-colors">
            <img src="/favicon-48.png" alt="" width="20" height="20" className="h-5 w-5 rounded" />
            <span className="whitespace-nowrap">areuli.design<OutArrow className="ml-[0.4em]" /></span>
          </a>
        </div>
        <div className="max-sm:order-first max-sm:col-span-2 max-sm:mb-8 max-sm:border-b max-sm:border-white/12 max-sm:pt-4 max-sm:pb-6 min-w-0">
          <div className="max-sm:hidden text-white/45 mb-3">{tx('Say hello', 'მომწერე')}</div>
          {/* the address stays whole: its own row on a phone, never split mid-word */}
          <a href={`mailto:${EMAIL}`} className={`${link} whitespace-nowrap max-sm:text-[17px]`}>{EMAIL}</a>
          <div className="text-white/55 sm:mt-1.5">{tx('Georgia', 'საქართველო')}</div>
        </div>
      </div>
      <div className="mt-8 sm:mt-16 max-sm:border-t max-sm:border-white/12 max-sm:pt-5 flex justify-between gap-x-4 text-white/45 text-[12.5px] sm:text-[13px]">
        <span>{tx('Designed and developed by Salome Mosiava', 'დიზაინი და დეველოპმენტი: სალომე მოსიავა')}</span>
        <span className="whitespace-nowrap">© 2026</span>
      </div>
    </footer>
  );
}

const Framed = createContext(false);
/** What every light page is wrapped in. The frame itself stands once around all of them (SiteShell), so inside it this is only the page. */
export function BakedShell({ children }: { children: ReactNode }) {
  return useContext(Framed) ? <>{children}</> : <Frame>{children}</Frame>;
}

/**
 * The frame as a route around the light pages: the bar, the WhatsApp tab and
 * the footer stay where they are while the page between them changes. A page
 * that is opened comes up in one short breath, on a phone from the right when
 * it lies deeper and from the left when the back button leads out of it; the
 * browser's own way back is instant. Both return to the place that was left
 * (components/scroll-to-top.tsx).
 */
export function SiteShell() {
  const { pathname } = useLocation();
  const { bare } = useI18n();
  const type = useNavigationType();
  // on a phone the open page fades for a moment before it gives way, and only once its successor is here:
  // on a slow line it stays as it is until then
  const soft = useRef(false);
  const [out, setOut] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    soft.current && historyAction !== 'POP' && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let t = 0, off = false;
    void fetchPage(blocker.location.pathname).then(() => {
      if (off) return;
      setOut(true);
      t = window.setTimeout(() => blocker.proceed(), LEAVE);
    });
    return () => { off = true; clearTimeout(t); };
  }, [blocker]);
  useEffect(() => {
    soft.current = window.matchMedia('(hover: none) and (max-width: 639px)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = 0;
    fadeThen = (go) => { if (!soft.current) { go(); return; } setOut(true); t = window.setTimeout(go, LEAVE); };
    return () => { clearTimeout(t); fadeThen = (go) => go(); };
  }, []);
  const [shown, setShown] = useState(pathname);
  if (shown !== pathname) { setShown(pathname); setOut(false); } // in the same breath as the page itself
  const leaving = blocker.state === 'unblocked' ? null : blocker.location.pathname;
  const left = useRef<string | null>(null); // the page before this one
  const arrives = useMemo(() => {
    const was = left.current;
    if (was === null) return undefined; // the first one is simply there
    if (stepsBack) return 'page-back';
    if (type === 'POP') return undefined;
    return depth(bare) > 0 && depth(bare) >= depth(was) ? 'page-push' : 'page-in';
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { left.current = bare; stepsBack = false; }, [bare]);
  useEffect(() => {
    // the other pages' chunks, quietly, once the first page has loaded and settled
    const go = () => { void import('./page'); void fetchParts().catch(() => { /* fetched again when the page is opened */ }); };
    let t = 0;
    const later = () => { t = window.setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 4000 }) : go()), 3000); };
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
    return () => { clearTimeout(t); window.removeEventListener('load', later); };
  }, []);
  return (
    <Framed.Provider value>
      <Going.Provider value={leaving}>
        <Frame>
          <div key={pathname} className={out ? 'page-out' : arrives}><Outlet /></div>
        </Frame>
      </Going.Provider>
    </Framed.Provider>
  );
}

/** Corner pills, the bar on a phone, the tab, the badge, the footer */
function Frame({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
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
  // What is around the page takes its colour: the browser's own bar, and what shows
  // when the page is pulled past its top. At the lower end it is the black of the contact section.
  useEffect(() => {
    const root = document.documentElement;
    let t = 0;
    const paint = () => {
      let c = 'rgb(255, 255, 255)';
      for (const q of document.elementsFromPoint(window.innerWidth / 2, 2)) {
        // only what runs from edge to edge: a picture or a button that passes by is not the page
        if (!pageRef.current?.contains(q) || q.clientWidth < window.innerWidth * 0.98) continue;
        const b = getComputedStyle(q).backgroundColor;
        if (/^rgb\(/.test(b)) { c = b; break; }
      }
      const low = window.scrollY + window.innerHeight * 2.2 > root.scrollHeight;
      root.style.setProperty('--behind', low ? '#111' : c);
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { if (m.getAttribute('content') !== c) m.setAttribute('content', c); });
    };
    const soon = () => { clearTimeout(t); t = window.setTimeout(paint, 140); };
    soon();
    window.addEventListener('scroll', soon, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener('scroll', soon); };
  }, [pathname]);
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
        <BackButton />
        {/* the page lifts off the contact section, which waits underneath */}
        <div ref={pageRef} className="relative z-[1] bg-white rounded-b-[28px] sm:rounded-b-[44px]">
          <main id="main-content" tabIndex={-1} className="outline-none max-sm:overflow-x-clip">
            {children}
          </main>
          <SwingingBadge key={pathname} />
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
          html:has(.baked), html:has(.baked) body { background: var(--behind, #111); color-scheme: light; }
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
