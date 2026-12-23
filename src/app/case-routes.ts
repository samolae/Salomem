import { createElement } from 'react';
import { fetchPart, type Part } from './baked/parts';
/*
 * Case studies are React Router lazy routes: the router waits for the
 * module before committing the navigation, so a view transition always
 * captures the finished page instead of an empty Suspense fallback.
 * The same loaders back preloadRoute(), called on hover/focus/touch of
 * a case link, which makes the page open instantly.
 */
export const caseRoutes = {
  // The white case layout (./baked/case-page) is kept for later; the dark
  // case pages stay live
  '/projects/aurum': () =>
    Promise.all([import('./components/aurum-case-study'), import('./baked/product-case')]).then(([m, w]) => ({ Component: () => createElement(w.ProductCase, { current: '/projects/aurum' }, createElement(m.AurumCaseStudy)) })),
  '/projects/schenker': () =>
    Promise.all([import('./components/schenker-case-study'), import('./baked/product-case')]).then(([m, w]) => ({ Component: () => createElement(w.ProductCase, { current: '/projects/schenker' }, createElement(m.SchenkerCaseStudy)) })),
  '/projects/unispace': () =>
    Promise.all([import('./components/unispace-case-study'), import('./baked/product-case')]).then(([m, w]) => ({ Component: () => createElement(w.ProductCase, { current: '/projects/unispace' }, createElement(m.UnispaceCaseStudy)) })),
  '/projects/gv-capital': () =>
    import('./baked/gv-case').then((m) => ({ Component: m.GvCase })),
  '/projects/fitmeal': () =>
    import('./baked/fitmeal-case').then((m) => ({ Component: m.FitmealCase })),
  '/projects/dasturi': () =>
    import('./baked/dasturi-case').then((m) => ({ Component: m.DasturiCase })),
  '/projects/scope': () =>
    import('./baked/scope-case').then((m) => ({ Component: m.ScopeCase })),
  '/projects/gagua': () =>
    import('./baked/gagua-case').then((m) => ({ Component: m.GaguaCase })),
  '/projects/zummo': () =>
    import('./baked/zummo-case').then((m) => ({ Component: m.ZummoCase })),
  '/projects/mardi': () =>
    import('./baked/social-cases').then((m) => ({ Component: m.MardiCase })),
  '/projects/carmall': () =>
    import('./baked/social-cases').then((m) => ({ Component: m.CarmallCase })),
  '/projects/gtcc': () =>
    import('./baked/social-cases').then((m) => ({ Component: m.GtccCase })),
  '/projects/arena': () =>
    import('./baked/social-cases').then((m) => ({ Component: m.ArenaCase })),
} as const;

/** Home, work galleries, services and contact all share one page module */
export const homeRoute = () =>
  import('./baked/page').then((m) => ({ Component: m.BakedPage }));

let booted = false;
/** main.tsx, once the first page is up: from then on pages are turned, not loaded */
export const endBoot = () => { booted = true; };

/**
 * The same page module, with the content of the page that is about to open. On
 * a first visit nothing waits for the content: it is in the HTML already and
 * hydrates on its own (baked/page.tsx, baked/home.tsx).
 */
export const pageRoute = (part: Part) => () =>
  Promise.all([homeRoute(), booted ? fetchPart(part) : null]).then(([m]) => m);

/** The frame every light page stands in: it stays while the pages in it change */
export const shellRoute = () =>
  import('./baked/shell').then((m) => ({ Component: m.SiteShell }));

export type CasePath = keyof typeof caseRoutes;

/** Warm the case-study chunk ahead of a click. Safe to call repeatedly. */
export function preloadRoute(path: string) {
  const load = (caseRoutes as Record<string, () => Promise<unknown>>)[path];
  if (load) load().catch(() => { /* retried on navigation */ });
}

const PARTS: Record<string, Part> = {
  '/': 'home', '/work': 'work', '/work/ux-ui': 'cases', '/work/case-studies': 'cases', '/work/social-media-ads': 'ads',
  '/work/social-media-motion': 'motion', '/services': 'services', '/contact': 'contact',
};
/** Everything a page needs to open; settles when it is here, and also when it could not be fetched (the router tries again) */
export function fetchPage(path: string): Promise<unknown> {
  const load = (caseRoutes as Record<string, () => Promise<unknown>>)[path];
  const part = PARTS[path];
  return (load ? load() : part ? Promise.all([homeRoute(), fetchPart(part)]) : Promise.resolve()).catch(() => {});
}
