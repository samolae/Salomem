/*
 * Google Analytics 4, property "Portfolio" (stream https://samole.ge).
 *
 * gtag.js is about 150 KB of script, so it stays out of the page load: it is
 * requested on the visitor's first real input (mouse move, tap, wheel, key)
 * or, failing that, a few seconds after the page has loaded. Scroll events
 * are not used: the site fires its own on load, and only trusted (user)
 * events count. Commands queued in
 * dataLayer before then are sent once it arrives, so nothing is lost, and the
 * first render and PageSpeed numbers stay as they were.
 *
 * Route changes (react-router pushState) are counted by GA4's enhanced
 * measurement ("page changes based on browser history events"), so no
 * manual page_view is sent here.
 *
 * The Content-Security-Policy in vercel.json allows the Google hosts this
 * needs (script, connect, img).
 */
export const GA_ID = 'G-TVPPTC0ZV0';

const TRIGGERS = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown'] as const;
const FALLBACK_MS = 6000;

type Gtag = (...args: unknown[]) => void;

export function startAnalytics() {
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return;

  const w = window as unknown as { dataLayer: unknown[]; gtag: Gtag };
  w.dataLayer = w.dataLayer || [];
  // gtag.js reads the arguments object itself, so this must stay a plain function
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', GA_ID);

  let requested = false;
  const load = (e?: Event) => {
    if (requested || (e && !e.isTrusted)) return;
    requested = true;
    TRIGGERS.forEach((t) => window.removeEventListener(t, load));
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(s);
  };

  TRIGGERS.forEach((t) => window.addEventListener(t, load, { passive: true }));
  const later = () => setTimeout(() => load(), FALLBACK_MS);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
}
