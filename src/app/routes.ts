import { lazy } from 'react';
import type { RouteObject } from 'react-router';
import { ScrollToTopLayout } from './components/scroll-to-top';
import { GlobalLayout } from './components/global-layout';
import { caseRoutes, pageRoute, shellRoute } from './case-routes';

// HomePage (/, /work/*, /services, /contact) is a lazy route like the case
// studies, so a case study no longer downloads the whole home page. Static
// pages modulepreload their route chunk (scripts/prerender.mjs) and main.tsx
// loads it before hydrating, so first paint and hydration are unchanged.
const PixelManager = lazy(() =>
  import('./components/pixel-manager').then((m) => ({ default: m.PixelManager }))
);
const NotFound = lazy(() =>
  import('./components/not-found').then((m) => ({ default: m.NotFound }))
);

/**
 * Route table shared by the browser router (main.tsx) and the build-time
 * prerender (entry-server.tsx), so both render exactly the same tree.
 */
export const routes: RouteObject[] = [
  {
    Component: ScrollToTopLayout,
    // Shown only while a lazy case study loads on a direct first visit
    HydrateFallback: () => null,
    children: [
      {
        Component: GlobalLayout,
        children: [
          {
            // one frame for all of them, so the bar, the tab and the footer stay put while the page changes
            lazy: shellRoute,
            children: [
              { path: '/',                         lazy: pageRoute('home') },
              { path: '/work',                     lazy: pageRoute('work') },
              { path: '/work/ux-ui',               lazy: pageRoute('cases') },
              { path: '/work/case-studies',        lazy: pageRoute('cases') },
              { path: '/work/social-media-ads',    lazy: pageRoute('ads') },
              { path: '/work/social-media-motion', lazy: pageRoute('motion') },
              { path: '/work/:category',           lazy: pageRoute('home') },
              { path: '/contact',                  lazy: pageRoute('contact') },
              { path: '/services',                 lazy: pageRoute('services') },
              { path: '/projects/aurum',           lazy: caseRoutes['/projects/aurum'] },
              { path: '/projects/schenker',        lazy: caseRoutes['/projects/schenker'] },
              { path: '/projects/unispace',        lazy: caseRoutes['/projects/unispace'] },
              { path: '/projects/gv-capital',      lazy: caseRoutes['/projects/gv-capital'] },
              { path: '/projects/fitmeal',         lazy: caseRoutes['/projects/fitmeal'] },
              { path: '/projects/dasturi',         lazy: caseRoutes['/projects/dasturi'] },
              { path: '/projects/scope',           lazy: caseRoutes['/projects/scope'] },
              { path: '/projects/zummo',           lazy: caseRoutes['/projects/zummo'] },
              { path: '/projects/gagua',           lazy: caseRoutes['/projects/gagua'] },
              { path: '/projects/mardi', lazy: caseRoutes['/projects/mardi'] },
              { path: '/projects/carmall', lazy: caseRoutes['/projects/carmall'] },
              { path: '/projects/gtcc', lazy: caseRoutes['/projects/gtcc'] },
              { path: '/projects/arena', lazy: caseRoutes['/projects/arena'] },
            ],
          },
          { path: '/tools/pixel',              Component: PixelManager },
          { path: '*',                         Component: NotFound },
        ],
      },
    ],
  },
];

/** Every page that gets static HTML at build time (scripts/prerender.mjs) */
export const PRERENDER_PATHS = [
  '/',
  '/work',
  '/work/ux-ui',
  '/work/case-studies',
  '/work/social-media-ads',
  '/work/social-media-motion',
  '/services',
  '/contact',
  '/projects/aurum',
  '/projects/schenker',
  '/projects/unispace',
  '/projects/fitmeal',
  '/projects/gv-capital',
  '/projects/dasturi',
  '/projects/scope',
  '/projects/zummo',
  '/projects/gagua',
  '/projects/mardi',
  '/projects/carmall',
  '/projects/gtcc',
  '/projects/arena',
];
