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
 * A third canvas holds the frost on the glass around the edges.
 * "Pause motion" and reduced motion stop the falling snow; the plow still
 * works. Everything stops after SNOW_UNTIL and draws nothing.
 */

/** the last moment of the season: Old New Year, 14 January, in Tbilisi */
const SNOW_UNTIL = Date.UTC(2027, 0, 14, 20, 0, 0);

const CELL = 3; // css px per grid cell
const BRUSH = 30; // plow radius, css px
const ALPHA = 0.97; // how much of the drum the full layer hides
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

/** a tile of snow crystals, in device pixels, laid over the lying snow only: each one a bright grain with a tiny cold shadow */
function grainTile(dpr: number) {
  const n = Math.round(200 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const d = img.data;
  for (let i = 0; i < n * n; i++) { // a faint powder
    const k = i * 4, grey = 160 + Math.random() * 40;
    d[k] = grey - 8; d[k + 1] = grey - 2; d[k + 2] = grey + 14; d[k + 3] = Math.random() < 0.18 ? 10 + Math.random() * 16 : Math.random() * 6;
  }
  g.putImageData(img, 0, 0);
  const count = Math.round((n * n) / (95 * dpr * dpr));
  for (let j = 0; j < count; j++) {
    const x = Math.random() * n, y = Math.random() * n, r = (0.4 + Math.random() * 0.75) * dpr;
    g.fillStyle = 'rgba(120,140,175,0.18)';
    g.beginPath(); g.arc(x + 0.7 * dpr, y + 0.9 * dpr, r, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  return c;
}

/** falling flakes: 0 a soft round one, 1 a clump of a few, 2 a big out-of-focus one close to the eye */
function flakeSprite(dpr: number, kind: 0 | 1 | 2) {
  const n = Math.round(48 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, soft: number) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.45 * (1 - soft) + 0.1, 'rgba(255,255,255,0.92)');
    grd.addColorStop(0.8, 'rgba(196,208,228,0.38)'); // a cool edge, so a flake shows against white too
    grd.addColorStop(1, 'rgba(196,208,228,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  };
  const m = n / 2;
  if (kind === 0) blob(m, m, n * 0.3, 0.2);
  else if (kind === 1) { blob(m - n * 0.08, m, n * 0.22, 0.3); blob(m + n * 0.1, m - n * 0.06, n * 0.18, 0.3); blob(m + n * 0.02, m + n * 0.11, n * 0.16, 0.3); }
  else {
    const grd = g.createRadialGradient(m, m, 0, m, m, n * 0.48);
    grd.addColorStop(0, 'rgba(255,255,255,0.75)');
    grd.addColorStop(0.55, 'rgba(250,252,255,0.45)');
    grd.addColorStop(0.85, 'rgba(205,215,232,0.16)');
    grd.addColorStop(1, 'rgba(205,215,232,0)');
    g.fillStyle = grd; g.fillRect(0, 0, n, n);
  }
  return c;
}

/** where the low sun catches a crystal: a short bright flash with thin rays */
function glintSprite(dpr: number) {
  const n = Math.round(24 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const m = n / 2;
  let grd = g.createRadialGradient(m, m, 0, m, m, m * 0.55);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(225,240,255,0.75)');
  grd.addColorStop(1, 'rgba(180,215,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, n, n);
  for (const [w, h] of [[m * 0.95, 0.06 * n], [0.06 * n, m * 0.95]]) { // the four rays
    grd = g.createRadialGradient(m, m, 0, m, m, Math.max(w, h));
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(m - w, m - h / 2, w * 2, h);
  }
  return c;
}

/**
 * Frost on the glass around the edges: an icy haze, and feathery crystals
 * that grow in from the border and branch like ferns, longest in the corners.
 * Drawn once per size into its own canvas.
 */
function drawFrost(fctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, seed: number) {
  let rs = seed * 9301 + 49297;
  const rnd = () => ((rs = (rs * 9301 + 49297) % 233280) / 233280);
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.clearRect(0, 0, w, h);
  const scale = Math.max(0.6, Math.min(1.15, Math.min(w, h) / 800));

  // the haze: thickest at the edges, gone a little way in
  const band = 70 * scale;
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const g = fctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(214,229,248,0.7)');
    g.addColorStop(0.45, 'rgba(226,237,251,0.26)');
    g.addColorStop(1, 'rgba(240,245,252,0)');
    fctx.fillStyle = g; fctx.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, 0, band, 0, 0, w, band);
  edge(0, h, 0, h - band, 0, h - band, w, band);
  edge(0, 0, band, 0, 0, 0, band, h);
  edge(w, 0, w - band, 0, w - band, 0, band, h);

  // the crystals: ice ferns, straight stems with paired shoots at sixty degrees
  const fern = (x: number, y: number, a: number, len: number, width: number, depth: number) => {
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    fctx.lineWidth = width;
    fctx.beginPath(); fctx.moveTo(x, y); fctx.lineTo(ex, ey); fctx.stroke();
    if (depth <= 0 || len < 5) return;
    const n = Math.max(2, Math.round(len / (7 + rnd() * 4)));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const bx = x + (ex - x) * t, by = y + (ey - y) * t;
      const sl = len * 0.34 * (1 - t * 0.65) * (0.75 + rnd() * 0.5);
      for (const side of [-1, 1]) if (rnd() < 0.8) fern(bx, by, a + side * (Math.PI / 3 + (rnd() - 0.5) * 0.12), sl, width * 0.62, depth - 1);
    }
  };

  fctx.lineCap = 'round';
  fctx.shadowColor = 'rgba(70,105,160,0.5)';
  fctx.shadowBlur = 2;
  fctx.strokeStyle = 'rgba(255,255,255,0.95)';
  const perim = 2 * (w + h);
  const gap = 44 * scale;
  for (let d = rnd() * gap; d < perim; d += gap * (0.5 + rnd())) {
    let x: number, y: number, inward: number, along: number;
    if (d < w) { x = d; y = 0; inward = Math.PI / 2; along = x / w; }
    else if (d < w + h) { x = w; y = d - w; inward = Math.PI; along = y / h; }
    else if (d < 2 * w + h) { x = w - (d - w - h); y = h; inward = -Math.PI / 2; along = x / w; }
    else { x = 0; y = h - (d - 2 * w - h); inward = 0; along = y / h; }
    // longer toward the corners, where frost gathers first
    const corner = Math.max(0, 1 - Math.min(along, 1 - along) * 4.2);
    if (rnd() > 0.4 + corner * 0.6) continue;
    const len = (14 + rnd() * 30 + corner * corner * 120) * scale;
    fern(x, y, inward + (rnd() - 0.5) * 1.3, len, (1.1 + rnd() * 0.6) * scale, 2);
  }
  fctx.shadowBlur = 0;
}

type Flake = { x: number; y: number; s: number; vy: number; sway: number; ph: number; w: number; land: number; k: 0 | 1 | 2; rot: number; vr: number };
type Glint = { x: number; y: number; ph: number; sp: number; sz: number };

export function SnowLayer({ ready }: { ready: () => Promise<unknown> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fallRef = useRef<HTMLCanvasElement>(null);
  const frostRef = useRef<HTMLCanvasElement>(null);
  const { paused } = useMotionPause();
  const pausedRef = useRef(paused);
  const wakeRef = useRef<() => void>(() => {});
  useEffect(() => { pausedRef.current = paused; wakeRef.current(); }, [paused]);

  useEffect(() => {
    const canvas = ref.current, fall = fallRef.current, frost = frostRef.current;
    if (!canvas || !fall || !frost || !snowSeason()) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    let cleanup = () => {};

    // after the drum has its first pictures, so the snow never delays them
    ready().then(() => {
      if (!alive) return;
      const ctx = canvas.getContext('2d');
      const fctx = fall.getContext('2d');
      const xctx = frost.getContext('2d');
      if (!ctx || !fctx || !xctx) return;

      const seed = (Math.random() * 1000) | 0;
      let dpr = 1, cssW = 0, cssH = 0, gw = 0, gh = 0;
      let H = new Float32Array(0), T = new Float32Array(0); // the snow now, and the snow it settles back to
      let grid: HTMLCanvasElement, gctx: CanvasRenderingContext2D, img: ImageData;
      let grain: CanvasPattern | null = null;
      const sdpr = Math.min(2, window.devicePixelRatio || 1);
      const sprites = [flakeSprite(sdpr, 0), flakeSprite(sdpr, 1), flakeSprite(sdpr, 2)];
      const glintImg = glintSprite(sdpr);
      let flakes: Flake[] = [];
      let glints: Glint[] = [];
      let E = new Float32Array(0); // a fixed unevenness, so the plow's edge crumbles
      let B = new Float32Array(0); // where a button lies under the snow
      let tracks = false; // anything plowed that has not filled back in yet

      const newFlake = (top: boolean): Flake => {
        const depth = Math.random();
        const s = depth < 0.55 ? 1.8 + Math.random() * 1.6 : depth < 0.9 ? 3.2 + Math.random() * 2.6 : 7 + Math.random() * 6; // far, middle, near
        const k: 0 | 1 | 2 = s > 6.5 ? 2 : s > 3.2 && Math.random() < 0.5 ? 1 : 0;
        return {
          k, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.6,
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
        canvas.width = fall.width = frost.width = Math.round(cssW * dpr); canvas.height = fall.height = frost.height = Math.round(cssH * dpr);
        gw = Math.ceil(cssW / CELL) + 2; gh = Math.ceil(cssH / CELL) + 2;
        H = new Float32Array(gw * gh); T = new Float32Array(gw * gh);
        for (let y = 0; y < gh; y++) {
          const ty = y / gh;
          for (let x = 0; x < gw; x++) {
            const px = x * CELL, py = y * CELL;
            let h = 1.0 + (fbm(px / 260, py / 260, seed) - 0.5) * 0.5; // drifts
            h += (fbm(px / 40, py / 40, seed + 5) - 0.5) * 0.24 + (fbm(px / 13, py / 13, seed + 6) - 0.5) * 0.07; // lumps the light picks out
            h += Math.max(0, ty - 0.7) * 0.6; // deeper along the bottom
            T[y * gw + x] = H[y * gw + x] = h;
          }
        }
        // the buttons marked data-snow-bury lie under the snow: it rises over them, a little thinner,
        // so their shape shows the way things show under a fresh fall
        B = new Float32Array(gw * gh);
        const cr = canvas.getBoundingClientRect();
        canvas.parentElement?.querySelectorAll<HTMLElement>('[data-snow-bury]').forEach((el) => {
          const inner = el.querySelectorAll<HTMLElement>('a, button');
          for (const it of inner.length ? Array.from(inner) : [el]) {
            const b = it.getBoundingClientRect();
            if (b.width < 2 || b.height < 2) continue;
            const bx = b.left - cr.left + b.width / 2, by = b.top - cr.top + b.height / 2;
            const hw = b.width / 2, hh = b.height / 2, rad = Math.min(hh, 22);
            const x0 = Math.max(0, Math.floor((bx - hw - 12) / CELL) + 1), x1 = Math.min(gw - 1, Math.ceil((bx + hw + 12) / CELL) + 1);
            const y0 = Math.max(0, Math.floor((by - hh - 12) / CELL) + 1), y1 = Math.min(gh - 1, Math.ceil((by + hh + 12) / CELL) + 1);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const qx = Math.abs((x - 1) * CELL + CELL / 2 - bx) - (hw - rad), qy = Math.abs((y - 1) * CELL + CELL / 2 - by) - (hh - rad);
              const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; // < 0 inside
              const i = y * gw + x;
              const rise = Math.min(1, Math.max(0, (9 - dist) / 12));
              T[i] += 0.3 * rise * rise * (3 - 2 * rise); H[i] = T[i];
              B[i] = Math.max(B[i], Math.min(1, Math.max(0, (2 - dist) / 4)));
            }
          }
        });
        E = new Float32Array(gw * gh);
        for (let i = 0; i < E.length; i++) E[i] = vnoise((i % gw) * 0.4, Math.floor(i / gw) * 0.4, seed + 9) * 0.7 + hash(i, 3, seed) * 0.3;
        tracks = false;
        grid = document.createElement('canvas');
        grid.width = gw; grid.height = gh;
        gctx = grid.getContext('2d')!;
        img = gctx.createImageData(gw, gh);
        grain = ctx.createPattern(grainTile(dpr), 'repeat');
        const n = Math.round(Math.min(220, Math.max(70, (cssW * cssH) / 7000)));
        flakes = Array.from({ length: n }, () => newFlake(false));
        glints = Array.from({ length: Math.round(Math.min(320, (cssW * cssH) / 4500)) }, () => ({
          x: Math.random() * cssW, y: Math.random() * cssH, ph: Math.random() * 100, sp: 0.6 + Math.random() * 1.6, sz: 3 + Math.random() * 7,
        }));
        shade(0, 0, gw - 1, gh - 1);
        draw();
        drawFrost(xctx, cssW, cssH, dpr, seed);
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
            const a = cover * cover * (3 - 2 * cover) * (ALPHA + Math.min(0.07, Math.max(0, h - 1) * 0.12)) * (1 - 0.3 * B[i]);
            const glow = Math.max(0, lit) * 9, shadow = Math.max(0, -lit);
            const k = i * 4;
            d[k] = Math.min(255, 238 + glow * 1.6 - shadow * 34);
            d[k + 1] = Math.min(255, 242 + glow * 1.4 - shadow * 27);
            d[k + 2] = Math.min(255, 249 + glow - shadow * 12);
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
          const dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[y * gw + x] * 0.28);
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
            const dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[y * gw + x] * 0.28);
            if (q >= 1 && q < 1.8) {
              const ahead = (dx * mx + dy * my) / (q * r);
              const i = y * gw + x;
              H[i] = Math.min(2.2, H[i] + share * Math.sin(((q - 1) / 0.8) * Math.PI) * (1 + 0.6 * Math.max(0, ahead)) + (Math.random() < 0.03 ? Math.random() * 0.3 : 0));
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
          // glints on the lying snow: brief flashes, only where it lies deep
          fctx.globalCompositeOperation = 'source-over';
          for (const gl of glints) {
            const v = Math.sin(t * gl.sp + gl.ph);
            if (v < 0.93) continue;
            const hcell = H[Math.min(gh - 1, Math.floor(gl.y / CELL) + 1) * gw + Math.min(gw - 1, Math.floor(gl.x / CELL) + 1)];
            if (hcell < 0.75) continue;
            const a = (v - 0.93) / 0.07;
            fctx.globalAlpha = a * a;
            const z = gl.sz * (0.6 + a * 0.6);
            fctx.drawImage(glintImg, gl.x - z / 2, gl.y - z / 2, z, z);
          }
          for (let i = 0; i < flakes.length; i++) {
            const f = flakes[i];
            f.y += f.vy * dt;
            f.x += (7 + Math.sin(t * 0.3) * 5) * dt; // a light wind that comes and goes
            const x = f.x + Math.sin(t * f.w + f.ph) * f.sway;
            // middle and near flakes settle onto the snow, the far ones fall past
            const fade = f.s > 3 ? Math.min(1, Math.max(0, (f.land - f.y) / 40)) : 1;
            if (f.y > cssH + 12 || x > cssW + 30 || fade <= 0) { flakes[i] = newFlake(true); continue; }
            const size = f.s * (f.k === 2 ? 2.6 : 2.4);
            fctx.globalAlpha = (f.k === 2 ? 0.7 : f.s < 3 ? 0.8 : 0.95) * fade;
            if (f.k === 1) {
              f.rot += f.vr * dt;
              fctx.save(); fctx.translate(x, f.y); fctx.rotate(f.rot);
              fctx.drawImage(sprites[1], -size / 2, -size / 2, size, size);
              fctx.restore();
            } else fctx.drawImage(sprites[f.k], x - size / 2, f.y - size / 2, size, size);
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
      frost.style.opacity = '1';
      if (reduced) { canvas.style.transition = 'none'; fall.style.transition = 'none'; frost.style.transition = 'none'; }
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
      <canvas ref={frostRef} aria-hidden className="pointer-events-none absolute inset-0 z-[7] block h-full w-full" style={{ opacity: 0, transition: 'opacity 3s ease-out' }} />
    </>
  );
}
