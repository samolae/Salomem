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

  trackContactLinks();
  trackCalBookings();
}

/*
 * Contact actions, the numbers that matter for a portfolio. Each one is its
 * own GA4 event so it can be marked as a key event in GA (Admin > Key events):
 *
 *   generate_lead     contact form sent (only after formsubmit.co says OK)
 *   booking_open      a "Book a call" / Cal.com link clicked
 *   booking_complete  a call actually booked in the Cal.com window
 *   whatsapp_click    wa.me link
 *   email_click       mailto: link
 *   phone_click       tel: link
 *   contact_copy      email or phone copied with the copy button
 *   social_click      LinkedIn, Behance, Instagram, Upwork (param: network)
 */
export function track(name: string, params?: Record<string, string | number>) {
  const w = window as unknown as { gtag?: Gtag };
  if (typeof w.gtag === 'function') w.gtag('event', name, params ?? {});
}

const SOCIAL: [RegExp, string][] = [
  [/linkedin\.com/i, 'linkedin'],
  [/behance\.net/i, 'behance'],
  [/instagram\.com/i, 'instagram'],
  [/upwork\.com/i, 'upwork'],
];

/** One listener for every link on every page, including ones added later */
function trackContactLinks() {
  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (/^mailto:/i.test(href)) track('email_click');
      else if (/^tel:/i.test(href)) track('phone_click');
      else if (/wa\.me\//i.test(href)) track('whatsapp_click');
      else if (/cal\.com\//i.test(href)) track('booking_open');
      else {
        const hit = SOCIAL.find(([re]) => re.test(href));
        if (hit) track('social_click', { network: hit[1] });
      }
    },
    { capture: true, passive: true }
  );
}

/*
 * The Cal.com window (booking.tsx) is an iframe in embed mode, which reports
 * its events to this page with postMessage ({ originator: 'CAL', type }).
 * Cal sends both bookingSuccessful and bookingSuccessfulV2 for one booking,
 * so repeats within a few seconds are dropped.
 */
function trackCalBookings() {
  let last = 0;
  window.addEventListener('message', (e) => {
    if (!/^https:\/\/([a-z0-9-]+\.)?cal\.com$/i.test(e.origin)) return;
    const d = e.data as { originator?: string; type?: string; method?: string } | null;
    if (!d || d.originator !== 'CAL') return;
    const type = String(d.type || d.method || '');
    if (!/^bookingSuccessful/.test(type) && !/^rescheduleBookingSuccessful/.test(type)) return;
    const now = Date.now();
    if (now - last < 5000) return;
    last = now;
    track('booking_complete');
  });
}
