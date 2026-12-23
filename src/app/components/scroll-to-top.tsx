import { useEffect, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router';
import { isHydrating } from '../hydration';

/*
 * Where each visited page was left, by its place in the history. Kept for the
 * tab's life, so the way back finds it after a visit to another site too.
 */
const STORE = 'samole-places';
const places: Record<string, number> = (() => {
  try { return JSON.parse(sessionStorage.getItem(STORE) || '{}'); } catch { return {}; }
})();

/*
 * On a phone the first level of the site works like the tabs of an app: the bar
 * at the bottom brings each one back at the place it was left (baked/shell.tsx).
 */
const TABS = new Set(['/', '/work', '/services', '/contact']);
const tabs: Record<string, number> = {};

const jump = (y: number) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });

/**
 * ScrollToTopLayout, wraps all routes via react-router. A page that is opened
 * starts at its top; the way back (the browser's button, the swipe from the
 * edge) returns to the place the page was left at.
 *
 * Also handles deep-link `?section=` scrolling.
 */
export function ScrollToTopLayout() {
  const { pathname, search, key, state } = useLocation();
  const type = useNavigationType();
  const isFirst = useRef(true);
  const prevPathname = useRef(pathname);
  const now = useRef(key);

  // the browser's own way back would move the old page before the new one is there
  useEffect(() => {
    const s = window.history;
    s.scrollRestoration = 'manual';
    const onScroll = () => {
      places[now.current] = window.scrollY;
      if (TABS.has(prevPathname.current)) tabs[prevPathname.current] = window.scrollY;
    };
    const onHide = () => {
      s.scrollRestoration = 'auto'; // a reload stays where it was
      try { sessionStorage.setItem(STORE, JSON.stringify(places)); } catch { /* private mode */ }
    };
    const onShow = () => { s.scrollRestoration = 'manual'; };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    return () => {
      s.scrollRestoration = 'auto';
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  // before the new page is painted
  useLayoutEffect(() => {
    now.current = key;
    if (isFirst.current) {
      isFirst.current = false;
      prevPathname.current = pathname;
      // Prerendered page: the visitor may already have scrolled the static
      // HTML before JavaScript arrived, so leave the position alone
      if (!isHydrating()) jump(0);
      return;
    }
    // Only on actual route changes (a filter in the address is not one)
    if (prevPathname.current === pathname) return;
    prevPathname.current = pathname;
    const y = type === 'POP' ? places[key] ?? 0 : (state as { tab?: boolean } | null)?.tab ? tabs[pathname] ?? 0 : 0;
    jump(y);
    if (y < 1) return;
    // parts of the page that take their height a moment later: hold the place until it can be reached, or a hand takes over
    let left = 40, raf = 0;
    const stop = () => { cancelAnimationFrame(raf); HANDS.forEach((e) => window.removeEventListener(e, stop)); };
    const hold = () => {
      if (Math.abs(window.scrollY - y) > 1) jump(y);
      if (--left > 0) raf = requestAnimationFrame(hold); else stop();
    };
    const HANDS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    HANDS.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    raf = requestAnimationFrame(hold);
    return stop;
  }, [pathname, key, type, state]);

  // Deep-link section scrolling via ?section=
  useEffect(() => {
    const params = new URLSearchParams(search);
    const section = params.get('section');
    if (section) {
      // Wait for content to render, then scroll to section
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = document.getElementById(section);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    }
  }, [search]);

  return <Outlet />;
}

/**
 * scrollContentToTop, utility for scrolling within the HomePage
 * when sidebar section changes. Scrolls both the window and any
 * scrollable ancestor to the top instantly (pre-animation) to
 * avoid jarring mid-scroll content swaps.
 */
export function scrollContentToTop(behavior: ScrollBehavior = 'instant') {
  window.scrollTo({ top: 0, left: 0, behavior });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

/**
 * Utility: smooth-scroll a ref into view when content expands.
 * Use inside useEffect after state change to auto-scroll expanded panels.
 */
export function scrollToRef(
  ref: React.RefObject<HTMLElement | null>,
  opts?: { offset?: number; behavior?: ScrollBehavior }
) {
  if (!ref.current) return;
  const top = ref.current.getBoundingClientRect().top + window.scrollY - (opts?.offset ?? 80);
  window.scrollTo({ top, behavior: opts?.behavior ?? 'smooth' });
}
