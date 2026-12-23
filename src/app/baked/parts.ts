import type { ComponentType } from 'react';

/*
 * The content of the light pages, each in its own chunk.
 *
 * Moving from one page to another used to swap the page first and fetch what
 * goes in it afterwards: for a moment there was nothing between the top of the
 * screen and the end of the page, and the end of the page showed. Now the
 * router waits for these (case-routes.ts, pageRoute), and a page finds its
 * content here, ready, on its very first render.
 */
export type Part = 'home' | 'work' | 'cases' | 'services' | 'contact' | 'ads' | 'motion';

export const LOAD: Record<Part, () => Promise<ComponentType<any>>> = {
  home: () => import('./home-rest').then((m) => m.HomeRest),
  work: () => import('./work').then((m) => m.WorkContent),
  cases: () => import('./case-studies').then((m) => m.CaseStudiesContent),
  services: () => import('./pages').then((m) => m.ServicesContent),
  contact: () => import('./pages').then((m) => m.ContactContent),
  ads: () => import('./pages').then((m) => m.AdsContent),
  motion: () => import('./pages').then((m) => m.MotionContent),
};

export const ready: Partial<Record<Part, ComponentType<any>>> = {};
export const fetchPart = (p: Part) => LOAD[p]().then((c) => { ready[p] = c; });
/** all of them, quietly, once a page has loaded and settled */
export const fetchParts = () => Promise.all((Object.keys(LOAD) as Part[]).map(fetchPart));
