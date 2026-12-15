import { useEffect, useRef } from 'react';

/*
 * Winter: a layer of powder snow over the home drum, like frost on a window.
 * The pointer (or a finger) plows through it: the path clears down to the
 * glass and the snow it moves piles up along the edges. Nothing refills, so
 * the visitor's own tracks stay until the page is reloaded.
 *
 * The snow is a height field on a coarse grid (one cell per CELL css px). Only
 * the cells a stroke touched are re-shaded; the grid is then scaled up smooth
 * and a fixed grain is laid over it, so it reads as powder and not as a blur.
 * The canvas takes no pointer events: the drum, its tiles and buttons work
 * exactly as before. It shows only until SNOW_UNTIL and draws nothing after.
 */

/** the last moment of the season: Old New Year, 14 January, in Tbilisi */
const SNOW_UNTIL = Date.UTC(2027, 0, 14, 20, 0, 0);

const CELL = 3; // css px per grid cell
const BRUSH = 30; // plow radius, css px
const ALPHA = 0.84; // how much of the drum the full layer hides

export function snowSeason(now = Date.now()) {
  return now < SNOW_UNTIL;
}

/* ---------- value noise, for drifts that are not flat ---------- */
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

/** a tile of fine grey grain, in device pixels, laid over the snow only */
function grainTile(dpr: number) {
  const n = Math.round(160 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const d = img.data;
  for (let i = 0; i < n * n; i++) {
    const r = Math.random();
    const k = i * 4;
    if (r < 0.018) { d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = 255; } // a glint
    else { const grey = 110 + Math.random() * 40; d[k] = grey; d[k + 1] = grey; d[k + 2] = grey + 8; d[k + 3] = r < 0.25 ? 20 + Math.random() * 26 : Math.random() * 12; }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** `ready` resolves once the drum has asked for its first pictures */
export function SnowLayer({ ready }: { ready: () => Promise<unknown> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !snowSeason()) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    let cleanup = () => {};

    // after the drum has its first pictures, so the snow never delays them
    ready().then(() => {
      if (!alive) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const seed = (Math.random() * 1000) | 0;
      let dpr = 1, cssW = 0, cssH = 0, gw = 0, gh = 0;
      let H = new Float32Array(0);
      let grid: HTMLCanvasElement, gctx: CanvasRenderingContext2D, img: ImageData;
      let grain: CanvasPattern | null = null;

      const build = () => {
        const r = canvas.getBoundingClientRect();
        cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
        dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
        gw = Math.ceil(cssW / CELL) + 2; gh = Math.ceil(cssH / CELL) + 2;
        H = new Float32Array(gw * gh);
        for (let y = 0; y < gh; y++) {
          const ty = y / gh;
          for (let x = 0; x < gw; x++) {
            const px = x * CELL, py = y * CELL;
            let h = 0.95 + (fbm(px / 240, py / 240, seed) - 0.5) * 0.35; // soft drifts
            h += Math.max(0, ty - 0.7) * 0.5; // a little deeper along the bottom
            H[y * gw + x] = h;
          }
        }
        grid = document.createElement('canvas');
        grid.width = gw; grid.height = gh;
        gctx = grid.getContext('2d')!;
        img = gctx.createImageData(gw, gh);
        grain = ctx.createPattern(grainTile(dpr), 'repeat');
        shade(0, 0, gw - 1, gh - 1);
        draw();
      };

      /** light from the top left: slopes facing it brighten, the far sides of the rims go a cool grey */
      const shade = (x0: number, y0: number, x1: number, y1: number) => {
        const d = img.data;
        x0 = Math.max(1, x0); y0 = Math.max(1, y0); x1 = Math.min(gw - 2, x1); y1 = Math.min(gh - 2, y1);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const i = y * gw + x;
            const h = H[i];
            const gx = H[i + 1] - H[i - 1], gy = H[i + gw] - H[i - gw];
            const lit = Math.max(-1, Math.min(1, (gx * 0.55 + gy * 0.83) * -2.2)); // > 0 faces the light
            const cover = Math.min(1, Math.max(0, h / 0.6));
            const a = cover * cover * (3 - 2 * cover) * ALPHA + Math.max(0, Math.min(0.1, (h - 1.1) * 0.2));
            const glow = Math.max(0, lit) * 8, shadow = Math.max(0, -lit);
            const k = i * 4;
            d[k] = Math.min(255, 246 + glow - shadow * 38);
            d[k + 1] = Math.min(255, 247 + glow - shadow * 34);
            d[k + 2] = Math.min(255, 250 + glow - shadow * 27);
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
        const cx = px / CELL + 1, cy = py / CELL + 1, r = BRUSH / CELL, rim = r * 1.5;
        const x0 = Math.max(1, Math.floor(cx - rim)), x1 = Math.min(gw - 2, Math.ceil(cx + rim));
        const y0 = Math.max(1, Math.floor(cy - rim)), y1 = Math.min(gh - 2, Math.ceil(cy + rim));
        if (x0 > x1 || y0 > y1) return null;
        let moved = 0, weights = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const dx = x - cx, dy = y - cy, q = Math.sqrt(dx * dx + dy * dy) / r;
          if (q < 1) {
            const s = 0.78 * (1 - Math.max(0, (q - 0.6) / 0.4) ** 2);
            const i = y * gw + x, take = H[i] * s;
            H[i] -= take; moved += take;
          } else if (q < 1.5) {
            const ahead = (dx * mx + dy * my) / (q * r);
            weights += Math.sin(((q - 1) / 0.5) * Math.PI) * (1 + 0.6 * Math.max(0, ahead));
          }
        }
        if (weights > 0 && moved > 0) {
          const share = (moved * 0.55) / weights; // the rest of it flies off as powder
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const dx = x - cx, dy = y - cy, q = Math.sqrt(dx * dx + dy * dy) / r;
            if (q >= 1 && q < 1.5) {
              const ahead = (dx * mx + dy * my) / (q * r);
              const i = y * gw + x;
              H[i] = Math.min(2.2, H[i] + share * Math.sin(((q - 1) / 0.5) * Math.PI) * (1 + 0.6 * Math.max(0, ahead)));
            }
          }
        }
        return [x0, y0, x1, y1];
      };

      // the strokes since the last frame, drawn on the next one
      let last: { x: number; y: number } | null = null;
      const pending: number[] = [];
      let raf = 0;
      const frame = () => {
        raf = 0;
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
        if (bx0 <= bx1) { shade(bx0 - 1, by0 - 1, bx1 + 1, by1 + 1); draw(); }
      };

      const onMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of evs.length ? evs : [e]) {
          const x = ev.clientX - r.left, y = ev.clientY - r.top;
          if (x < -BRUSH || y < -BRUSH || x > r.width + BRUSH || y > r.height + BRUSH) { last = null; continue; }
          pending.push(x, y);
        }
        if (pending.length && !raf) raf = requestAnimationFrame(frame);
      };
      const onLeave = () => { last = null; };
      const onUp = (e: PointerEvent) => { if (e.pointerType !== 'mouse') last = null; };

      let resizeTimer = 0;
      const onResize = () => {
        clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          const r = canvas.getBoundingClientRect();
          if (Math.abs(r.width - cssW) > 2 || Math.abs(r.height - cssH) > 40) build(); // the phone's bar coming and going is not a resize
        }, 200);
      };

      build();
      canvas.style.opacity = '1';
      if (reduced) canvas.style.transition = 'none';
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onLeave, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      window.addEventListener('resize', onResize);
      cleanup = () => {
        cancelAnimationFrame(raf);
        clearTimeout(resizeTimer);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onLeave);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('resize', onResize);
      };
    });

    return () => { alive = false; cleanup(); };
  }, [ready]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-[5] block h-full w-full"
      style={{ opacity: 0, transition: 'opacity 1.6s ease-out' }}
    />
  );
}
