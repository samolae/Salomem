/*
 * Terminal as a case study, taken off the site on 2026-11-30.
 *
 * Terminal now lives only in the Social media ads gallery
 * (/work/social-media-ads, `adsBrands` in src/app/baked/data.ts), with the
 * same five pictures. /projects/terminal redirects there (vercel.json).
 *
 * Nothing in src/ imports this file. It keeps every piece that was removed,
 * so the case can be put back as it was. Kept until Salome confirms it can
 * be deleted.
 *
 * To put the case back:
 *   1. src/app/baked/social-media.ts   the `tm` list (and its adsTerminal imports)
 *   2. src/app/baked/social-cases.tsx  TERMINAL and TerminalCase (and `tm` in its import)
 *   3. src/app/baked/case-studies.tsx  the card in STUDIES (after Mardi Holding),
 *                                      the line in SOLVED, `tm` and adsTerminal1 in the imports
 *   4. src/app/case-routes.ts, src/app/routes.ts (route + PRERENDER_PATHS),
 *      src/app/components/global-layout.tsx (BAKED_PATHS),
 *      scripts/prerender.mjs (ROUTE_SOURCE), vercel.json (rewrite slug list,
 *      and remove the /projects/terminal redirect)
 */

/* ── src/app/baked/social-media.ts ─────────────────────────────────── */
// import { adsTerminal1, adsTerminal2, adsTerminal3, adsTerminal4, adsTerminal5 } from './data';
export const tm = [im(adsTerminal1, 1, 1, 'Ready for a fresh start?'), im(adsTerminal2, 1, 1, '20% off this month'), im(adsTerminal3, 9, 16, 'Monthly memberships, story'), im(adsTerminal4, 1, 1, 'Discount on Terminal spaces'), im(adsTerminal5, 1, 1, '24/7 access')];

/* ── src/app/baked/social-cases.tsx ────────────────────────────────── */
export const TERMINAL: SocialCaseData = {
  path: '/projects/terminal', brand: 'Terminal', handle: 'terminal.ge',
  year: '2024',
  avatar: `${CLD}/image/upload/f_auto,q_auto/v1773916799/terminal_hcftru.webp`,
  tags: [SOCIAL, ADS, L('Offers', 'შეთავაზებები')],
  facts: [fact(CLIENT, ['Terminal', 'ტერმინალი']), fact(['Year', 'წელი'], ['2024', '2024']), fact(SECTOR, ['Coworking and offices', 'ქოვორკინგი და ოფისები']), fact(WORK, ['Offer posts, stories', 'შეთავაზების პოსტები, სთორები']), fact(FORMAT, ['1:1, 9:16', '1:1, 9:16'])],
  seo: { title: 'Terminal | Social Media Case Study', description: 'Membership offers for Terminal coworking spaces in Georgia: posts and stories where the space leads and the offer is one line.', keywords: 'Terminal, coworking, social media, ad design, Georgia, Salome Mosiava' },
  cover: { bg: '#121212', reels: [tm[1], tm[2], tm[4]], line: L('Your 24/7 office', 'შენი 24/7 ოფისი') },
  brief: L('Terminal runs coworking and office spaces. The brief: fill memberships with monthly offers, in English and in Georgian, for the feed and for stories.', 'ტერმინალი ქოვორკინგ და საოფისე სივრცეებს მართავს. ამოცანა: ყოველთვიური შეთავაზებებით წევრობების გაყიდვა, ინგლისურად და ქართულად, ფიდისა და სთორისთვის.'),
  challenge: L('A discount every month can quickly look like a flyer. The posts had to sell the place first and the price second.', 'ყოველთვიური ფასდაკლება სწრაფად იქცევა ფლაერად. პოსტს ჯერ სივრცე უნდა გაეყიდა და მერე ფასი.'),
  strategy: L('The space itself leads every post, the offer sits in one short line, and the same strip of facts runs along the bottom: 24/7 access, the Terminal card, free events. One frame, many months.', 'ყველა პოსტში მთავარი თავად სივრცეა, შეთავაზება ერთ მოკლე ხაზშია, ქვემოთ კი ერთი და იგივე ზოლი: 24/7 წვდომა, ტერმინალის ბარათი, უფასო ღონისძიებები. ერთი ჩარჩო, ბევრი თვე.'),
  feed: tm, pair: [tm[0], tm[3]], strip: [tm[1], tm[2], tm[4], tm[0], tm[3]], wallBg: '#121212',
};

export const TerminalCase = () => <SocialCase d={TERMINAL} />;

/* ── src/app/baked/case-studies.tsx: the card in STUDIES ───────────── */
const TERMINAL_CARD = {
  to: '/projects/terminal', title: 'Terminal',
  en: 'Membership offers for coworking spaces: the space leads, the offer is one line.',
  ka: 'შეთავაზებები ქოვორკინგ სივრცეებისთვის: მთავარი სივრცეა, შეთავაზება ერთი ხაზია.',
  tags: [{ en: 'Social media', ka: 'სოციალური მედია' }],
  cover: <MosaicCover bg="#121212" items={pool(tm)} widths={[1.25, 0.8, 1.1, 0.9]} shift={3} />,
  peek: adsTerminal1,
};

/* ── src/app/baked/case-studies.tsx: the line in SOLVED ────────────── */
const TERMINAL_SOLVED = {
  '/projects/terminal': ['A discount every month, without looking like a flyer.', 'ყოველთვიური ფასდაკლება ისე, რომ ფლაერს არ დაემსგავსოს.'],
};

/* ── src/app/case-routes.ts ────────────────────────────────────────── */
//  '/projects/terminal': () =>
//    import('./baked/social-cases').then((m) => ({ Component: m.TerminalCase })),

/* ── src/app/routes.ts ─────────────────────────────────────────────── */
//  { path: '/projects/terminal', lazy: caseRoutes['/projects/terminal'] },
//  PRERENDER_PATHS: '/projects/terminal',
