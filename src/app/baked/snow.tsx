import { useEffect, useRef } from 'react';
import { useMotionPause } from './shell';

/*
 * Winter: a deep layer of snow over the home drum, with snow still falling.
 * The pointer (or a finger) plows through it: the path clears down to the
 * work underneath and the snow it moves piles up along the edges. The falling
 * snow slowly fills the tracks back in, so the drum is under snow again a
 * minute after the visitor stops.
 *
 * The lying snow is a height field on a coarse grid (one cell per CELL css
 * px), shaded with light from the top left and scaled up smooth, with a fixed
 * grain and glints over it so it reads as snow and not as a blur. The falling
 * flakes are a second canvas of soft sprites in three depths. Neither canvas
 * takes pointer events: the drum, its tiles and buttons work as before.
 * "Pause motion" and reduced motion stop the falling snow; the plow still
 * works. Everything stops after SNOW_UNTIL and draws nothing.
 */

/** the last moment of the season: Old New Year, 14 January, in Tbilisi */
const SNOW_UNTIL = Date.UTC(2027, 0, 14, 20, 0, 0);

const CELL = 3; // css px per grid cell
const BRUSH = 30; // plow radius, css px
const ALPHA = 0.93; // how much of the drum the full layer hides
const REFILL_S = 22; // time constant of the tracks filling back in

export function snowSeason(now = Date.now()) {
  return now < SNOW_UNTIL;
}

/* ---------- value noise, for drifts and lumps ---------- */
function hash(x: number, y: number, s: number) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, s: number) {
  return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 1) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 2) * 0.15;
}

/** a tile of fine grain and glints, in device pixels, laid over the lying snow only */
function grainTile(dpr: number) {
  const n = Math.round(180 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const d = img.data;
  for (let i = 0; i < n * n; i++) {
    const r = Math.random();
    const k = i * 4;
    if (r < 0.004) { d[k] = 200; d[k + 1] = 222; d[k + 2] = 255; d[k + 3] = 150; } // a cold glint
    else if (r < 0.03) { d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = 255; } // a crystal
    else { const grey = 150 + Math.random() * 40; d[k] = grey - 6; d[k + 1] = grey - 2; d[k + 2] = grey + 10; d[k + 3] = r < 0.2 ? 16 + Math.random() * 20 : Math.random() * 9; }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** a soft flake with a faint cool shadow, so it shows on white too */
function flakeSprite(dpr: number) {
  const n = Math.round(32 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const r = n / 2;
  let grd = g.createRadialGradient(r + n * 0.04, r + n * 0.06, 0, r + n * 0.04, r + n * 0.06, r * 0.95);
  grd.addColorStop(0, 'rgba(80,100,140,0.26)');
  grd.addColorStop(1, 'rgba(80,100,140,0)');
  g.fillStyle = grd; g.fillRect(0, 0, n, n);
  grd = g.createRadialGradient(r, r, 0, r, r, r * 0.75);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.85)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, n, n);
  return c;
}

type Flake = { x: number; y: number; s: number; vy: number; sway: number; ph: number; w: number; land: number };

export function SnowLayer({ ready }: { ready: () => Promise<unknown> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fallRef = useRef<HTMLCanvasElement>(null);
  const { paused } = useMotionPause();
  const pausedRef = useRef(paused);
  const wakeRef = useRef<() => void>(() => {});
  useEffect(() => { pausedRef.current = paused; wakeRef.current(); }, [paused]);

  useEffect(() => {
    const canvas = ref.current, fall = fallRef.current;
    if (!canvas || !fall || !snowSeason()) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    let cleanup = () => {};

    // after the drum has its first pictures, so the snow never delays them
    ready().then(() => {
      if (!alive) return;
      const ctx = canvas.getContext('2d');
      const fctx = fall.getContext('2d');
      if (!ctx || !fctx) return;

      const seed = (Math.random() * 1000) | 0;
      let dpr = 1, cssW = 0, cssH = 0, gw = 0, gh = 0;
      let H = new Float32Array(0), T = new Float32Array(0); // the snow now, and the snow it settles back to
      let grid: HTMLCanvasElement, gctx: CanvasRenderingContext2D, img: ImageData;
      let grain: CanvasPattern | null = null;
      const sprite = flakeSprite(Math.min(2, window.devicePixelRatio || 1));
      let flakes: Flake[] = [];
      let tracks = false; // anything plowed that has not filled back in yet

      const newFlake = (top: boolean): Flake => {
        const depth = Math.random();
        const s = depth < 0.55 ? 1.8 + Math.random() * 1.6 : depth < 0.9 ? 3.2 + Math.random() * 2.6 : 6.5 + Math.random() * 5; // far, middle, near
        return {
          x: Math.random() * (cssW + 80) - 40,
          y: top ? -10 - Math.random() * 40 : Math.random() * cssH,
          s, vy: 16 + s * 8 + Math.random() * 10, sway: 6 + s * 2.2 + Math.random() * 10, ph: Math.random() * 6.28, w: 0.4 + Math.random() * 0.9,
          land: cssH * (0.25 + Math.random() * 0.85),
        };
      };

      const build = () => {
        const r = canvas.getBoundingClientRect();
        cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = fall.width = Math.round(cssW * dpr); canvas.height = fall.height = Math.round(cssH * dpr);
        gw = Math.ceil(cssW / CELL) + 2; gh = Math.ceil(cssH / CELL) + 2;
        H = new Float32Array(gw * gh); T = new Float32Array(gw * gh);
        for (let y = 0; y < gh; y++) {
          const ty = y / gh;
          for (let x = 0; x < gw; x++) {
            const px = x * CELL, py = y * CELL;
            let h = 1.0 + (fbm(px / 260, py / 260, seed) - 0.5) * 0.5; // drifts
            h += (fbm(px / 46, py / 46, seed + 5) - 0.5) * 0.12; // soft lumps the light picks out
            h += Math.max(0, ty - 0.7) * 0.6; // deeper along the bottom
            T[y * gw + x] = H[y * gw + x] = h;
          }
        }
        tracks = false;
        grid = document.createElement('canvas');
        grid.width = gw; grid.height = gh;
        gctx = grid.getContext('2d')!;
        img = gctx.createImageData(gw, gh);
        grain = ctx.createPattern(grainTile(dpr), 'repeat');
        const n = Math.round(Math.min(220, Math.max(70, (cssW * cssH) / 7000)));
        flakes = Array.from({ length: n }, () => newFlake(false));
        shade(0, 0, gw - 1, gh - 1);
        draw();
      };

      /** light from the top left: slopes facing it glow, the far sides of lumps and rims go a cold blue-grey */
      const shade = (x0: number, y0: number, x1: number, y1: number) => {
        const d = img.data;
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw - 1, x1); y1 = Math.min(gh - 1, y1);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const i = y * gw + x;
            const h = H[i];
            // neighbours one and two cells away, held at the border
            const xa = x > 0 ? 1 : 0, xb = x > 1 ? 2 : xa, xc = x < gw - 1 ? 1 : 0, xd = x < gw - 2 ? 2 : xc;
            const ya = y > 0 ? gw : 0, yb = y > 1 ? 2 * gw : ya, yc = y < gh - 1 ? gw : 0, yd = y < gh - 2 ? 2 * gw : yc;
            const gx = (H[i + xc] - H[i - xa]) * 0.6 + (H[i + xd] - H[i - xb]) * 0.2;
            const gy = (H[i + yc] - H[i - ya]) * 0.6 + (H[i + yd] - H[i - yb]) * 0.2;
            const lit = Math.tanh((gx * 0.55 + gy * 0.83) * -3); // > 0 faces the light, soft at the ends
            const cover = Math.min(1, Math.max(0, h / 0.5));
            const a = cover * cover * (3 - 2 * cover) * (ALPHA + Math.min(0.07, Math.max(0, h - 1) * 0.12));
            const glow = Math.max(0, lit) * 9, shadow = Math.max(0, -lit);
            const k = i * 4;
            d[k] = Math.min(255, 247 + glow - shadow * 32);
            d[k + 1] = Math.min(255, 248 + glow - shadow * 26);
            d[k + 2] = Math.min(255, 252 + glow - shadow * 14);
            d[k + 3] = Math.max(0, Math.min(255, a * 255));
          }
        }
        gctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      };

      const draw = () => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(grid, 1, 1, gw - 2, gh - 2, 0, 0, (gw - 2) * CELL * dpr, (gh - 2) * CELL * dpr);
        if (grain) {
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = grain;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.globalCompositeOperation = 'source-over';
        }
      };

      /** one stamp of the plow at (px, py) css, moving along (mx, my) */
      const plow = (px: number, py: number, mx: number, my: number) => {
        const cx = px / CELL + 1, cy = py / CELL + 1, r = BRUSH / CELL, rim = r * 1.8;
        const x0 = Math.max(2, Math.floor(cx - rim)), x1 = Math.min(gw - 3, Math.ceil(cx + rim));
        const y0 = Math.max(2, Math.floor(cy - rim)), y1 = Math.min(gh - 3, Math.ceil(cy + rim));
        if (x0 > x1 || y0 > y1) return null;
        let moved = 0, weights = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const dx = x - cx, dy = y - cy, q = Math.sqrt(dx * dx + dy * dy) / r;
          if (q < 1) {
            const s = 0.8 * (1 - Math.max(0, (q - 0.55) / 0.45) ** 2);
            const i = y * gw + x, take = H[i] * s;
            H[i] -= take; moved += take;
          } else if (q < 1.8) {
            const ahead = (dx * mx + dy * my) / (q * r);
            weights += Math.sin(((q - 1) / 0.8) * Math.PI) * (1 + 0.6 * Math.max(0, ahead));
          }
        }
        if (weights > 0 && moved > 0) {
          const share = (moved * 0.5) / weights; // the rest flies off as powder
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const dx = x - cx, dy = y - cy, q = Math.sqrt(dx * dx + dy * dy) / r;
            if (q >= 1 && q < 1.8) {
              const ahead = (dx * mx + dy * my) / (q * r);
              const i = y * gw + x;
              H[i] = Math.min(2.2, H[i] + share * Math.sin(((q - 1) / 0.8) * Math.PI) * (1 + 0.6 * Math.max(0, ahead)));
            }
          }
        }
        tracks = true;
        return [x0, y0, x1, y1];
      };

      /** the falling snow settles: tracks fill in, piles sink back, both toward the snow as it first lay */
      const settle = (dt: number) => {
        const up = 1 - Math.exp(-dt / REFILL_S), down = 1 - Math.exp(-dt / (REFILL_S * 2.5));
        let left = 0;
        for (let i = 0; i < H.length; i++) {
          const diff = T[i] - H[i];
          if (diff > 0.002) { H[i] += diff * up; left++; }
          else if (diff < -0.002) { H[i] += diff * down; left++; }
          else H[i] = T[i];
        }
        tracks = left > 0;
        shade(0, 0, gw - 1, gh - 1);
      };

      // ---- the loop: strokes, falling flakes, and now and then the settling ----
      let last: { x: number; y: number } | null = null;
      const pending: number[] = [];
      let raf = 0, prev = 0, settleAt = 0, visible = true, flakesDrawn = false;
      const falling = () => !reduced && !pausedRef.current && visible && !document.hidden;

      const frame = (now: number) => {
        raf = 0;
        const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
        prev = now;
        let dirty = false;

        // strokes since the last frame
        let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        for (let k = 0; k < pending.length; k += 2) {
          const x = pending[k], y = pending[k + 1];
          if (!last) { last = { x, y }; continue; }
          const dx = x - last.x, dy = y - last.y, len = Math.hypot(dx, dy);
          if (len > 400) { last = { x, y }; continue; } // a jump, not a stroke
          const steps = Math.max(1, Math.ceil(len / (BRUSH * 0.3)));
          const mx = len ? dx / len : 0, my = len ? dy / len : 0;
          for (let s = 1; s <= steps; s++) {
            const b = plow(last.x + (dx * s) / steps, last.y + (dy * s) / steps, mx, my);
            if (b) { bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]); bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]); }
          }
          last = { x, y };
        }
        pending.length = 0;
        if (bx0 <= bx1) { shade(bx0 - 1, by0 - 1, bx1 + 1, by1 + 1); dirty = true; }

        // the tracks fill back in, a few times a second (also when the falling is paused: it is slow)
        if (tracks && now >= settleAt && !document.hidden) {
          settle(settleAt ? Math.min(1, (now - settleAt + 200) / 1000) : 0.2);
          settleAt = now + 200;
          dirty = true;
        }
        if (dirty) draw();

        // the falling flakes
        if (falling()) {
          fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fctx.clearRect(0, 0, cssW, cssH);
          const t = now / 1000;
          for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.y += f.vy * dt;
            f.x += (7 + Math.sin(t * 0.3) * 5) * dt; // a light wind that comes and goes
            const x = f.x + Math.sin(t * f.w + f.ph) * f.sway;
            // middle and near flakes settle onto the snow, the far ones fall past
            const fade = f.s > 3 ? Math.min(1, Math.max(0, (f.land - f.y) / 40)) : 1;
            if (f.y > cssH + 12 || x > cssW + 30 || fade <= 0) { flakes[i] = newFlake(true); continue; }
            const size = f.s * 2.2;
            fctx.globalAlpha = (f.s < 3 ? 0.75 : 0.95) * fade;
            fctx.drawImage(sprite, x - size / 2, f.y - size / 2, size, size);
          }
          fctx.globalAlpha = 1;
          flakesDrawn = true;
        } else if (flakesDrawn && (reduced || pausedRef.current)) {
          fctx.setTransform(1, 0, 0, 1, 0, 0);
          fctx.clearRect(0, 0, fall.width, fall.height);
          flakesDrawn = false;
        }

        if (falling() || tracks || pending.length) schedule();
        else prev = 0;
      };
      const schedule = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
      wakeRef.current = schedule;

      const onMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of evs.length ? evs : [e]) {
          const x = ev.clientX - r.left, y = ev.clientY - r.top;
          if (x < -BRUSH || y < -BRUSH || x > r.width + BRUSH || y > r.height + BRUSH) { last = null; continue; }
          pending.push(x, y);
        }
        if (pending.length) schedule();
      };
      const onLeave = () => { last = null; };
      const onUp = (e: PointerEvent) => { if (e.pointerType !== 'mouse') last = null; };
      const onVis = () => { prev = 0; schedule(); };

      let resizeTimer = 0;
      const onResize = () => {
        clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          const r = canvas.getBoundingClientRect();
          if (Math.abs(r.width - cssW) > 2 || Math.abs(r.height - cssH) > 40) { build(); schedule(); } // the phone's bar coming and going is not a resize
        }, 200);
      };

      // nothing falls while the drum is scrolled out of sight
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; prev = 0; schedule(); });
      io.observe(canvas);

      build();
      canvas.style.opacity = '1';
      fall.style.opacity = '1';
      if (reduced) { canvas.style.transition = 'none'; fall.style.transition = 'none'; }
      schedule();
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onLeave, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('resize', onResize);
      cleanup = () => {
        cancelAnimationFrame(raf);
        clearTimeout(resizeTimer);
        io.disconnect();
        wakeRef.current = () => {};
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onLeave);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('resize', onResize);
      };
    });

    return () => { alive = false; cleanup(); };
  }, [ready]);

  const fade = { opacity: 0, transition: 'opacity 1.6s ease-out' };
  return (
    <>
      <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-[5] block h-full w-full" style={fade} />
      <canvas ref={fallRef} aria-hidden className="pointer-events-none absolute inset-0 z-[6] block h-full w-full" style={fade} />
    </>
  );
}
