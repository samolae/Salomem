import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from './i18n';

/*
 * A desktop folder with real things in it.
 *
 * Point at it and the front tips towards you; the prints that were standing in
 * it all along slide up out of the pocket, one after another, and only fan out
 * once they are clear of its mouth. Leave, and they drop back in first, then
 * the front falls shut with a small tap.
 *
 * Every part is a spring with its own weight, not a transition with a length:
 * going away halfway turns the movement round from where it is, at the speed it
 * has. The prints lean a little after the pointer.
 */

/** back: the leaf behind, with the tab; front: the leaf before it, top and bottom; deep: its shade */
type Tone = { back: [string, string]; front: [string, string]; deep: string };
export type Folder = { id: string; to: string; label: string; en: string; ka: string; countEn: string; countKa: string; tone: Tone; thumbs: string[] };

/** per print: how far it comes out (of its own height), how far it leans, its place in the row, and its weight */
const PRINTS = [
  { up: 62, fan: -11, x: -25, gate: 0.36, k: 98, c: 12.6, late: 0.05 },
  { up: 75, fan: 1.5, x: 0, gate: 0.18, k: 116, c: 13.6, late: 0 },
  { up: 59, fan: 12, x: 25, gate: 0.54, k: 88, c: 11.8, late: 0.1 },
];
const TIP = 33; // degrees the front tips
// plain desktop folders: matt, two leaves and a tab, nothing printed on them
const BACK = 'M0 16.5C0 12.4 3.1 9.5 7.2 9.5h28.3c2.9 0 4.8.8 6.7 2.6l2.6 2.5c1.5 1.4 2.9 1.9 5 1.9h63c4.1 0 7.2 3 7.2 7.1V92c0 4.4-3.6 8-8 8H8c-4.4 0-8-3.6-8-8z';
const FRONT = 'M7.5 0h105c4.3 0 7.5 3.2 7.5 7.5V67.5c0 4.7-3.8 8.5-8.5 8.5H8.5C3.8 76 0 72.2 0 67.5V7.5C0 3.2 3.2 0 7.5 0z';

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const CSS = `
  .wf-in{clip-path:inset(-120% -60% 3.5% -60%)}
  .wf-card{transform-origin:50% 108%}
  .wf-front{transform-origin:50% 100%}
  .wf-dim{opacity:0}.wf-mouth{opacity:0}.wf-floor{opacity:.3;transform:scale(.9,.7)}
  .wf[data-open] .wf-label{background:#2b6fe8;color:#fff}
  .wf:focus-visible .wf-label{outline:2px solid #111;outline-offset:2px}
`;

/** The row of folders; one is open at a time */
export function Folders({ list }: { list: Folder[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="flex justify-center gap-3 sm:gap-16 px-2 sm:px-8 pt-16 sm:pt-20 pb-8 sm:pb-10">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {list.map((f) => <FolderCard key={f.id} f={f} open={open === f.id} onOpen={setOpen} />)}
    </div>
  );
}

/** One folder: back with its tab, the prints, the dark of the pocket, and the front */
function FolderCard({ f, open, onOpen }: { f: Folder; open: boolean; onOpen: (id: string | null) => void }) {
  const { tx, to } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const move = useRef<{ open: (on: boolean) => void; lean: (x: number) => void } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const part = (n: string) => el.querySelector<HTMLElement>(n)!;
    const front = part('.wf-front'), dim = part('.wf-dim'), mouth = part('.wf-mouth'), floor = part('.wf-floor');
    const cards = Array.from(el.querySelectorAll<HTMLElement>('.wf-card'));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let want = false, since = 0, leanTo = 0, raf = 0, prev = 0;
    const tip = { x: 0, v: 0 }, lean = { x: 0, v: 0 };
    const p = cards.map(() => ({ x: 0, v: 0, r: 0, w: 0, out: false }));

    const draw = () => {
      const t = Math.max(0, tip.x);
      front.style.transform = t > 0.001 ? `perspective(3.6em) rotateX(${(-TIP * t).toFixed(2)}deg)` : '';
      dim.style.opacity = (0.035 * t).toFixed(3); // turned down, it gets less light from above
      mouth.style.opacity = Math.min(1, t * 1.2).toFixed(3);
      floor.style.opacity = (0.3 + 0.5 * t).toFixed(3);
      floor.style.transform = `scale(${(0.9 + 0.1 * t).toFixed(3)}, ${(0.7 + 0.3 * t).toFixed(3)})`;
      cards.forEach((c, i) => {
        const q = p[i], P = PRINTS[i];
        const free = smooth(0.3, 1, q.x); // clear of the pocket
        c.style.transform = q.x > 0.001 || Math.abs(q.r) > 0.02
          ? `translate(${((P.x + lean.x * 5) * free).toFixed(2)}%, ${(-P.up * q.x).toFixed(2)}%) rotate(${q.r.toFixed(2)}deg)` : '';
      });
    };

    const step = (now: number) => {
      raf = 0;
      const dt = prev ? Math.min(0.04, (now - prev) / 1000) : 1 / 60;
      prev = now; since += dt;
      let busy = false;
      for (let left = dt; left > 1e-6; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        const highest = Math.max(...p.map((q) => q.x));
        // the front waits for the prints to be back before it falls shut
        const at = want ? 1 : highest > 0.34 ? 0.82 : 0;
        const k = want ? 128 : 110, c = want ? 14.6 : 12.6;
        tip.v += ((at - tip.x) * k - tip.v * c) * h; tip.x += tip.v * h;
        if (tip.x < 0) { tip.x = 0; tip.v *= -0.28; } // it taps the back
        lean.v += (((want ? leanTo : 0) - lean.x) * 70 - lean.v * 12) * h; lean.x += lean.v * h;
        p.forEach((q, i) => {
          const P = PRINTS[i];
          if (want && tip.x > P.gate) q.out = true; // the mouth is wide enough for it
          if (!want && since > P.late) q.out = false;
          const kk = q.out ? P.k : 128, cc = q.out ? P.c : 18;
          q.v += (((q.out ? 1 : 0) - q.x) * kk - q.v * cc) * h; q.x += q.v * h;
          if (q.x < 0) { q.x = 0; q.v = 0; } // it stands on the bottom of the pocket
          const free = smooth(0.3, 1, q.x);
          const turn = (P.fan + lean.x * 6.5) * free;
          q.w += ((turn - q.r) * 95 - q.w * 10.5) * h; q.r += q.w * h;
          const room = 1.2 + 14 * smooth(0.12, 0.75, q.x); // inside the pocket there is no room to turn
          if (Math.abs(q.r) > room) { q.r = Math.sign(q.r) * room; q.w *= 0.4; }
        });
      }
      const still = (x: number, to: number, v: number) => Math.abs(x - to) < 0.0015 && Math.abs(v) < 0.02;
      if (!still(tip.x, want ? 1 : 0, tip.v) || Math.abs(lean.v) > 0.01 || Math.abs((want ? leanTo : 0) - lean.x) > 0.004) busy = true;
      p.forEach((q) => { if (!still(q.x, want ? 1 : 0, q.v) || Math.abs(q.w) > 0.15) busy = true; });
      if (!busy) {
        if (!want) { tip.x = tip.v = lean.x = lean.v = 0; p.forEach((q) => { q.x = q.v = q.r = q.w = 0; }); }
        prev = 0; draw(); return;
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(step); };

    move.current = {
      open(on) {
        if (on === want) return;
        want = on; since = 0;
        if (reduced) { // no movement: open or shut
          tip.x = on ? 1 : 0; p.forEach((q, i) => { q.x = on ? 1 : 0; q.r = on ? PRINTS[i].fan : 0; });
          draw(); return;
        }
        wake();
      },
      lean(x) { leanTo = x; if (want && !reduced) wake(); },
    };
    return () => { cancelAnimationFrame(raf); move.current = null; };
  }, []);
  useEffect(() => { move.current?.open(open); }, [open]);

  return (
    <Link
      to={to(f.to)}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') onOpen(f.id); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') onOpen(null); else window.setTimeout(() => onOpen(null), 600); }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        move.current?.lean(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
      }}
      // a finger has nothing to point with: the folder opens under it as it presses
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') onOpen(f.id); }}
      onPointerCancel={() => onOpen(null)}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onOpen(f.id); }}
      onBlur={() => onOpen(null)}
      className="wf group flex flex-col items-center gap-2.5 outline-none shrink-0"
      data-open={open || undefined}
      aria-label={`${tx(f.en, f.ka)}, ${tx(f.countEn, f.countKa)}`}
    >
      {/* the font size is the folder's width: the front's depth is measured in it */}
      <div ref={box} className="relative w-[92px] text-[92px] sm:w-[148px] sm:text-[148px] aspect-[6/5]">
        <div className="wf-floor pointer-events-none absolute inset-x-[-4%] bottom-[-9%] h-[17%]" style={{ background: 'radial-gradient(50% 50% at 50% 50%, rgba(40,24,10,0.34), rgba(40,24,10,0.12) 55%, transparent)' }} />
        <svg viewBox="0 0 120 100" className="absolute inset-0 w-full h-full" aria-hidden>
          <defs>
            <linearGradient id={`b-${f.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={f.tone.back[0]} />
              <stop offset="0.45" stopColor={f.tone.back[1]} />
            </linearGradient>
          </defs>
          <path d={BACK} fill={`url(#b-${f.id})`} />
        </svg>
        <div className="wf-in absolute inset-0">
          {f.thumbs.map((src, i) => (
            <div key={i} className="wf-card absolute left-1/2 top-[28%] w-[52%] aspect-[4/5] -ml-[26%] rounded-[4%] overflow-hidden bg-white p-[1.6%] shadow-[0_2px_4px_rgba(30,18,8,0.18),0_7px_16px_rgba(30,18,8,0.2)]" style={{ zIndex: i === 1 ? 2 : 1 }}>
              <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full rounded-[3%] object-cover" />
            </div>
          ))}
        </div>
        {/* it is dark down in the pocket: this is what makes the prints stand in it and not in front of it */}
        <div className="wf-mouth pointer-events-none absolute inset-x-0 top-[17%] h-[23%]" style={{ zIndex: 2, background: 'linear-gradient(to bottom, rgba(50,26,6,0), rgba(50,26,6,0.1) 35%, rgba(50,26,6,0.52))', maskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)' }} />
        <svg viewBox="0 0 120 76" className="wf-front absolute inset-x-0 bottom-0 w-full h-[76%]" style={{ zIndex: 3 }} aria-hidden>
          <defs>
            <linearGradient id={`g-${f.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={f.tone.front[0]} />
              <stop offset="1" stopColor={f.tone.front[1]} />
            </linearGradient>
          </defs>
          <path d={FRONT} fill={`url(#g-${f.id})`} />
          <path className="wf-dim" d={FRONT} fill={f.tone.deep} />
          <path d="M7.5.5h105c2.4 0 4.4 1 5.7 2.7M1.8 3.2C3.1 1.500 5.1.5 7.5.5" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="1" strokeLinecap="round" />
        </svg>
      </div>
      <div className="text-center leading-tight">
        <div className="wf-label text-[10.5px] sm:text-[13px] px-1 sm:px-1.5 py-0.5 rounded-[4px] text-[#111]" style={{ fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace' }}>{f.label}</div>
        {/* #6e6e6e: the lightest grey that still reads clearly at this size on the page's #f2f2f2 (contrast 4.5:1) */}
        <div className="mt-1 text-[10.5px] sm:text-[12px] text-[#6e6e6e]">{tx(f.countEn, f.countKa)}</div>
      </div>
    </Link>
  );
}
