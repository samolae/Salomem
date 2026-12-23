import { lazy, Suspense, useState } from 'react';
import { HeroCanvas, heroStarted } from './hero-canvas';
import { isHydrating } from '../hydration';
import { LOAD, ready } from './parts';

/*
 * The home page: the drum, then everything below it (home-rest.tsx). On a
 * first visit the page arrives prerendered, and the part below the drum
 * hydrates from its own chunk once the drum has asked for its first pictures,
 * so the code for the cases, logos and spotlights never delays the first
 * screen. Until then its HTML is already there, readable and unchanged.
 * Arriving from another page (no hydration), the router has fetched it already
 * (parts.ts).
 */
const Later = lazy(() =>
  (typeof window === 'undefined' || !isHydrating() ? Promise.resolve() : heroStarted())
    .then(LOAD.home)
    .then((c) => ({ default: c }))
);

export function HomeContent() {
  const [HomeRest] = useState(() => ready.home ?? Later);
  return (
    <>
      <HeroCanvas />
      {/* slides over the drum like a sheet of paper (.under and .over, styles/scroll.css) */}
      <div className="over relative z-[1] bg-white">
        <Suspense fallback={null}>
          <HomeRest />
        </Suspense>
      </div>
    </>
  );
}
