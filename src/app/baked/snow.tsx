import { useEffect, useRef } from 'react';
import { useMotionPause } from './shell';

/*
 * Winter: a thin layer of snow over the home drum, the work showing through
 * it, with snow still falling.
 * The pointer plows through it: the path clears down to the work underneath
 * and the snow it moves piles up along the edges.
 *
 * The call buttons lie under the snow. Snow cannot ride on a button that
 * moves: when one leans or rises, the layer lying on it comes loose by how
 * far the button moved under it, leaves with the button's own velocity at
 * that spot, flies, falls and lands around it as small lumps.
 *
 * The falling snow covers everything again at the rate it falls: a cleared
 * place stays clear for most of a minute and is gone in about two.
 *
 * The lying snow is a height field on a coarse grid (one cell per CELL css
 * px), shaded with light from the top left and scaled up smooth, with a real
 * snow surface and glints over it so it reads as snow and not as a blur. Only the
 * part of it that changed is shaded and drawn again, so wiping stays smooth. The falling
 * flakes are a second canvas of soft sprites in three depths. Neither canvas
 * takes pointer events: the drum, its tiles and buttons work as before.
 * A third canvas holds the frost on the glass around the edges.
 * Reduced motion stops the falling snow, and with it the covering; the plow
 * still works. Everything stops after SNOW_UNTIL.
 *
 * A touch screen has nothing to plow with: a finger moving up or down scrolls
 * the page and the browser takes the gesture away, so a layer there could only
 * be dabbed at and would keep the work hidden. It gets the falling snow, a
 * little lighter, and the frost, and no layer to clear.
 */

/** the last moment of the season: Old New Year, 14 January, in Tbilisi */
const SNOW_UNTIL = Date.UTC(2027, 0, 14, 20, 0, 0);

const CELL = 3; // css px per grid cell
const BRUSH = 40; // plow radius, css px
const CORE = 0.72; // the part of it that clears to the glass in one pass
const RIM = 1.5; // the moved snow piles up out to this many radii
const FILM = 0.66; // how much of the drum the resting layer hides: thin enough to see the work under it
const UNEVEN = 0.6; // how much more it hides where it lies a little deeper, and less where shallower
const HEAP = 0.95; // and where the plow has piled it up
const TILE = 256; // css px of its surface before it repeats
const LIGHT = 0.7; // how strongly its light and shade show
const HOLLOW = 0.07; // how much of the layer is taken away in the hollows: more than this and a dark picture under it looks like stone
const SNOWFALL = 1 / 220; // depth the falling snow lays down per second (the resting layer is about 1)
const SINK_S = 90; // time constant of piles sinking back
const BAND = 24; // rows of cells the falling snow is laid on in one frame

// snow thrown off a moving button
const STILL = 0.06; // css px a frame: less than this is not movement
const LOOSE = 1.6; // css px a button has to move for most of the snow on it to come loose
const EDGE = 3; // css px the layer on a button reaches past its edge
const FLICK = 1.5; // the snow leaves a little faster than the button moves: it is flicked, not carried
const BIT = 4.5; // snow in one flying bit, in cells of full depth
const KEEP = 0.24; // how much of the thrown snow stays as lumps where it lands; the rest is powder
const GRAVITY = 900; // css px/s²
const DRAG = 2.2; // per second: powder is light and the air slows it
const MAX_BITS = 700;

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

/**
 * The surface of the snow (public/winter/snow.webp, made by scripts/snow/texture.py): clumps of flakes that settled on
 * each other, in the same light as the drifts. Two patterns that repeat without a seam, in device pixels: the light and
 * shade to lay over the snow, and the hollows, where a little of the layer is taken away and more of the work shows.
 */
async function snowSurface(dpr: number) {
  const im = new Image();
  im.decoding = 'async';
  im.src = '/winter/snow.webp';
  await im.decode();
  const n = Math.round(TILE * dpr);
  const c = document.createElement('canvas');
  c.width = n * 2; c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, n * 2, n);
  const from = g.getImageData(0, 0, n * 2, n).data;
  const make = (at: (v: number, to: Uint8ClampedArray, k: number) => void, x0: number) => {
    const out = document.createElement('canvas');
    out.width = out.height = n;
    const o = out.getContext('2d')!, img = o.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) at(from[(y * n * 2 + x + x0) * 4], img.data, (y * n + x) * 4);
    o.putImageData(img, 0, 0);
    return out;
  };
  return {
    light: make((v, to, k) => { // white where the sun is on it, a cold blue in the shade
      const d = v - 128;
      if (d > 0) { to[k] = to[k + 1] = to[k + 2] = 255; to[k + 3] = d * 2.4; } else { to[k] = 104; to[k + 1] = 134; to[k + 2] = 186; to[k + 3] = -d * 1.9; }
    }, 0),
    hollows: make((v, to, k) => { to[k + 3] = v; }, n),
  };
}

/**
 * falling flakes: 0 a soft round one, 1 a clump of a few, 2 a big out-of-focus one close to the eye.
 * Over lying snow a flake is white with a cool edge. With no snow under it (bare) it falls in front of
 * the white page, where a white middle would leave only that edge, a ring: there it is cool all through.
 */
function flakeSprite(dpr: number, kind: 0 | 1 | 2, bare = false) {
  const n = Math.round(48 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, soft: number) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, bare ? 'rgba(226,234,249,1)' : 'rgba(255,255,255,1)');
    grd.addColorStop(0.45 * (1 - soft) + 0.1, bare ? 'rgba(218,228,246,0.94)' : 'rgba(255,255,255,0.92)');
    grd.addColorStop(0.8, bare ? 'rgba(198,211,234,0.4)' : 'rgba(196,208,228,0.38)'); // a cool edge, so a flake shows against white too
    grd.addColorStop(1, bare ? 'rgba(198,211,234,0)' : 'rgba(196,208,228,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  };
  const m = n / 2;
  if (kind === 0) blob(m, m, n * 0.3, 0.2);
  else if (kind === 1) { blob(m - n * 0.08, m, n * 0.22, 0.3); blob(m + n * 0.1, m - n * 0.06, n * 0.18, 0.3); blob(m + n * 0.02, m + n * 0.11, n * 0.16, 0.3); }
  else {
    const grd = g.createRadialGradient(m, m, 0, m, m, n * 0.48);
    grd.addColorStop(0, bare ? 'rgba(220,230,248,0.6)' : 'rgba(255,255,255,0.75)');
    grd.addColorStop(0.55, bare ? 'rgba(214,225,246,0.36)' : 'rgba(250,252,255,0.45)');
    grd.addColorStop(0.85, bare ? 'rgba(205,217,238,0.13)' : 'rgba(205,215,232,0.16)');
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

/** the shadow a flying bit of snow casts on the snow under it */
function shadowSprite(dpr: number) {
  const n = Math.round(24 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const m = n / 2;
  const grd = g.createRadialGradient(m, m, 0, m, m, m);
  grd.addColorStop(0, 'rgba(60,86,132,0.9)');
  grd.addColorStop(0.5, 'rgba(60,86,132,0.4)');
  grd.addColorStop(1, 'rgba(60,86,132,0)');
  g.fillStyle = grd; g.fillRect(0, 0, n, n);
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
/** a bit of snow in the air: (x, y) is the place on the snow under it, z how high it is */
type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; m: number };
/**
 * Where a button is. A point (u, v) of it, measured from its top left
 * corner, is at (a·u + c·v + tx, b·u + d·v + ty) on the canvas, in css px;
 * (rx, ry) is where that corner stands when nothing moves the button.
 */
type Pose = { a: number; b: number; c: number; d: number; tx: number; ty: number; w: number; h: number; rx: number; ry: number };
type Pill = { el: HTMLElement; root: HTMLElement; mover: HTMLElement | null; rad: number; prev: Pose | null; acc: number; away: boolean };

const STIR = ['pointerover', 'pointerout', 'pointerdown', 'focusin', 'focusout'] as const;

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
    // a phone or a tablet: only the fall and the frost (see above)
    const lite = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    let alive = true;
    let cleanup = () => {};

    // after the drum has its first pictures, so the snow never delays them; without its surface it still lies, only smooth
    const sheet = Math.min(2, window.devicePixelRatio || 1);
    ready().then(() => (lite ? null : snowSurface(sheet).catch(() => null))).then((surface) => {
      if (!alive) return;
      const ctx = canvas.getContext('2d');
      const fctx = fall.getContext('2d');
      const xctx = frost.getContext('2d');
      if (!ctx || !fctx || !xctx) return;

      const seed = (Math.random() * 1000) | 0;
      let dpr = 1, cssW = 0, cssH = 0, gw = 0, gh = 0;
      let H = new Float32Array(0), T = new Float32Array(0); // the snow now, and the snow as it first lay
      let grid: HTMLCanvasElement, gctx: CanvasRenderingContext2D, img: ImageData;
      let light: CanvasPattern | null = null, hollows: CanvasPattern | null = null;
      const sdpr = Math.min(2, window.devicePixelRatio || 1);
      const sprites = [flakeSprite(sdpr, 0, lite), flakeSprite(sdpr, 1, lite), flakeSprite(sdpr, 2, lite)];
      const glintImg = glintSprite(sdpr);
      const shadowImg = shadowSprite(sdpr);
      let flakes: Flake[] = [];
      let glints: Glint[] = [];
      let bits: Bit[] = [];
      let E = new Float32Array(0); // a fixed unevenness, so the plow's edge crumbles
      let B = new Float32Array(0); // where a button lies under the snow
      let Z = new Uint8Array(0); // round the buttons: nothing settles there while one of them is out of place
      let tracks = false; // anything moved that the falling snow has not covered again

      // the buttons under the snow
      const roots = Array.from(canvas.parentElement?.querySelectorAll<HTMLElement>('[data-snow-bury]') ?? []);
      const rootSize = new Map<HTMLElement, string>();
      let pills: Pill[] = [];
      let watchUntil = 0;

      // the cells changed in this frame, and all the cells changed since the snow last lay whole
      let dx0 = Infinity, dy0 = Infinity, dx1 = -Infinity, dy1 = -Infinity;
      let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
      let unsettled = false; // some of them are still not as the snow first lay
      let sweepY = Infinity, sweepDt = 0; // the settling pass in progress: its next row, and the time it stands for
      const touch = (x0: number, y0: number, x1: number, y1: number) => {
        dx0 = Math.min(dx0, x0); dy0 = Math.min(dy0, y0); dx1 = Math.max(dx1, x1); dy1 = Math.max(dy1, y1);
        sx0 = Math.min(sx0, x0); sy0 = Math.min(sy0, y0); sx1 = Math.max(sx1, x1); sy1 = Math.max(sy1, y1);
        tracks = unsettled = true;
      };

      const newFlake = (top: boolean): Flake => {
        const depth = Math.random();
        const s = depth < 0.55 ? 1.8 + Math.random() * 1.6 : depth < 0.9 ? 3.2 + Math.random() * 2.6 : 7 + Math.random() * 6; // far, middle, near
        const k: 0 | 1 | 2 = s > 6.5 ? 2 : s > 3.2 && Math.random() < 0.5 ? 1 : 0;
        return {
          k, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.6,
          x: Math.random() * (cssW + 80) - 40,
          y: top ? -10 - Math.random() * 40 : Math.random() * cssH,
          s, vy: 16 + s * 8 + Math.random() * 10, sway: 6 + s * 2.2 + Math.random() * 10, ph: Math.random() * 6.28, w: 0.4 + Math.random() * 0.9,
          land: lite ? Infinity : cssH * (0.25 + Math.random() * 0.85), // with no snow lying there is nothing to settle on: it falls past
        };
      };

      /** where a button is right now, read from the transform of whatever is moving it; cr is the canvas's box */
      const poseOf = (p: Pill, cr: DOMRect): Pose => {
        let m: DOMMatrixReadOnly | null = null;
        if (p.mover) {
          const tr = getComputedStyle(p.mover).transform;
          if (tr && tr !== 'none') m = new DOMMatrixReadOnly(tr);
        } else {
          // the nearest parent that is being transformed, found the first time it moves
          for (let n: HTMLElement | null = p.el; n && n !== p.root; n = n.parentElement) {
            const tr = getComputedStyle(n).transform;
            if (!tr || tr === 'none') continue;
            const mm = new DOMMatrixReadOnly(tr);
            if (!mm.isIdentity) { p.mover = n; m = mm; break; }
          }
        }
        const mv = p.mover;
        if (!mv) {
          const r = p.el.getBoundingClientRect();
          const x = r.left - cr.left, y = r.top - cr.top;
          return { a: 1, b: 0, c: 0, d: 1, tx: x, ty: y, w: r.width, h: r.height, rx: x, ry: y };
        }
        const a = m ? m.a : 1, b = m ? m.b : 0, c = m ? m.c : 0, d = m ? m.d : 1, e = m ? m.e : 0, f = m ? m.f : 0;
        const W = mv.offsetWidth, Hh = mv.offsetHeight;
        const org = getComputedStyle(mv).transformOrigin.split(' ');
        const ox = parseFloat(org[0]) || 0, oy = parseFloat(org[1]) || 0;
        // the box the browser reports bounds its four moved corners: that gives back where it stands unmoved
        let minx = Infinity, miny = Infinity;
        for (let k = 0; k < 4; k++) {
          const x = k & 1 ? W : 0, y = k & 2 ? Hh : 0;
          minx = Math.min(minx, ox + a * (x - ox) + c * (y - oy) + e);
          miny = Math.min(miny, oy + b * (x - ox) + d * (y - oy) + f);
        }
        const br = mv.getBoundingClientRect();
        const Ox = br.left - cr.left - minx, Oy = br.top - cr.top - miny;
        // the button inside the thing that moves it
        const inside = p.el !== mv && p.el.offsetParent === mv;
        const lx = inside ? p.el.offsetLeft + mv.clientLeft : 0, ly = inside ? p.el.offsetTop + mv.clientTop : 0;
        return {
          a, b, c, d,
          tx: Ox + ox + a * (lx - ox) + c * (ly - oy) + e, ty: Oy + oy + b * (lx - ox) + d * (ly - oy) + f,
          w: inside ? p.el.offsetWidth : W, h: inside ? p.el.offsetHeight : Hh,
          rx: Ox + lx, ry: Oy + ly,
        };
      };

      /** out of its resting place by more than half a pixel */
      const displaced = (p: Pose) => {
        for (let k = 0; k < 4; k++) {
          const u = k & 1 ? p.w : 0, v = k & 2 ? p.h : 0;
          if (Math.hypot(p.a * u + p.c * v + p.tx - (p.rx + u), p.b * u + p.d * v + p.ty - (p.ry + v)) > 0.5) return true;
        }
        return false;
      };

      const build = () => {
        const r = canvas.getBoundingClientRect();
        cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
        dpr = Math.min(2, window.devicePixelRatio || 1);
        fall.width = frost.width = Math.round(cssW * dpr); fall.height = frost.height = Math.round(cssH * dpr);
        if (lite) {
          // a touch screen: a lighter fall than where snow lies, and nothing lying
          flakes = Array.from({ length: Math.round(Math.min(120, Math.max(44, (cssW * cssH) / 7000))) }, () => newFlake(false));
          drawFrost(xctx, cssW, cssH, dpr, seed);
          return;
        }
        canvas.width = fall.width; canvas.height = fall.height;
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
        B = new Float32Array(gw * gh); Z = new Uint8Array(gw * gh);
        pills = [];
        for (const root of roots) {
          rootSize.set(root, root.offsetWidth + 'x' + root.offsetHeight);
          const inner = root.querySelectorAll<HTMLElement>('a, button');
          for (const el of inner.length ? Array.from(inner) : [root]) {
            const pl: Pill = { el, root, mover: null, rad: 0, prev: null, acc: 0, away: false };
            const pose = poseOf(pl, r);
            if (pose.w < 2 || pose.h < 2) continue; // not shown at this width
            const hw = pose.w / 2, hh = pose.h / 2;
            const rad = (pl.rad = Math.min(hw, hh, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
            pl.prev = pose; pl.away = displaced(pose);
            pills.push(pl);
            const bx = pose.rx + hw, by = pose.ry + hh; // its middle, where it rests
            const x0 = Math.max(0, Math.floor((bx - hw - 28) / CELL) + 1), x1 = Math.min(gw - 1, Math.ceil((bx + hw + 28) / CELL) + 1);
            const y0 = Math.max(0, Math.floor((by - hh - 28) / CELL) + 1), y1 = Math.min(gh - 1, Math.ceil((by + hh + 28) / CELL) + 1);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const qx = Math.abs((x - 0.5) * CELL - bx) - (hw - rad), qy = Math.abs((y - 0.5) * CELL - by) - (hh - rad);
              const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; // < 0 inside
              const i = y * gw + x;
              const rise = Math.min(1, Math.max(0, (9 - dist) / 12));
              T[i] += 0.3 * rise * rise * (3 - 2 * rise); H[i] = T[i];
              B[i] = Math.max(B[i], Math.min(1, Math.max(0, (2 - dist) / 4)));
              if (dist < 26) Z[i] = 1;
            }
          }
        }
        E = new Float32Array(gw * gh);
        for (let i = 0; i < E.length; i++) E[i] = vnoise((i % gw) * 0.4, Math.floor(i / gw) * 0.4, seed + 9) * 0.7 + hash(i, 3, seed) * 0.3;
        bits = [];
        tracks = unsettled = false;
        sx0 = sy0 = Infinity; sx1 = sy1 = -Infinity;
        sweepY = Infinity;
        grid = document.createElement('canvas');
        grid.width = gw; grid.height = gh;
        gctx = grid.getContext('2d')!;
        img = gctx.createImageData(gw, gh);
        if (surface) { light = ctx.createPattern(surface.light, 'repeat'); hollows = ctx.createPattern(surface.hollows, 'repeat'); }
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
        if (x0 > x1 || y0 > y1) return;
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
            const cover = Math.min(1, Math.max(0, h / 0.5)), heap = Math.min(1, Math.max(0, (h - 1.35) / 0.7));
            const thin = Math.min(HEAP, Math.max(0.12, FILM + UNEVEN * (h - 1)));
            const a = cover * cover * (3 - 2 * cover) * (thin + (HEAP - thin) * heap * heap * (3 - 2 * heap)) * (1 - 0.3 * B[i]);
            const glow = Math.max(0, lit) * 9, shadow = Math.max(0, -lit); // the shade is deep, or a see-through layer would lose its lumps
            const k = i * 4;
            d[k] = Math.min(255, 238 + glow * 1.6 - shadow * 48);
            d[k + 1] = Math.min(255, 242 + glow * 1.4 - shadow * 38);
            d[k + 2] = Math.min(255, 249 + glow - shadow * 17);
            d[k + 3] = Math.max(0, Math.min(255, a * 255));
          }
        }
        gctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      };

      /**
       * Put the cells x0..x1, y0..y1 of the layer on the screen (all of it by
       * default): the grid scaled up smooth, the grain over the snow only.
       * Cell 1 starts at the canvas's edge.
       */
      const draw = (x0 = 0, y0 = 0, x1 = gw - 1, y1 = gh - 1) => {
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw - 1, x1); y1 = Math.min(gh - 1, y1);
        if (x0 > x1 || y0 > y1) return;
        const k = CELL * dpr;
        // the device pixels those cells cover
        const X = Math.max(0, Math.floor((x0 - 1) * k)), Y = Math.max(0, Math.floor((y0 - 1) * k));
        const W = Math.min(canvas.width, Math.ceil(x1 * k)) - X, Hh = Math.min(canvas.height, Math.ceil(y1 * k)) - Y;
        if (W <= 0 || Hh <= 0) return;
        // two cells more of the grid than is shown, so the smoothing at the edge of the patch has its neighbours
        const sx = Math.max(0, x0 - 2), sy = Math.max(0, y0 - 2);
        const sw = Math.min(gw - 1, x1 + 2) - sx + 1, sh = Math.min(gh - 1, y1 + 2) - sy + 1;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath(); ctx.rect(X, Y, W, Hh); ctx.clip();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(X, Y, W, Hh);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(grid, sx, sy, sw, sh, (sx - 1) * k, (sy - 1) * k, sw * k, sh * k);
        if (light && hollows) {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.globalAlpha = HOLLOW;
          ctx.fillStyle = hollows;
          ctx.fillRect(X, Y, W, Hh);
          ctx.globalCompositeOperation = 'source-atop';
          ctx.globalAlpha = LIGHT;
          ctx.fillStyle = light;
          ctx.fillRect(X, Y, W, Hh);
        }
        ctx.restore();
      };

      /** cells x0..x1, y0..y1 changed: shade them and what their slope touches, and draw that part again */
      const paint = (x0: number, y0: number, x1: number, y1: number) => {
        shade(x0 - 2, y0 - 2, x1 + 2, y1 + 2);
        draw(x0 - 4, y0 - 4, x1 + 4, y1 + 4);
      };

      /** one stamp of the plow at (px, py) css, moving along (mx, my) */
      const plow = (px: number, py: number, mx: number, my: number) => {
        const cx = px / CELL + 0.5, cy = py / CELL + 0.5, r = BRUSH / CELL, rim = r * RIM;
        const x0 = Math.max(2, Math.floor(cx - rim)), x1 = Math.min(gw - 3, Math.ceil(cx + rim));
        const y0 = Math.max(2, Math.floor(cy - rim)), y1 = Math.min(gh - 3, Math.ceil(cy + rim));
        if (x0 > x1 || y0 > y1) return;
        // the pile along the edge: most of it ahead of the plow, and only where snow still lies, so cleared glass stays clear
        const pile = (i: number, q: number, dx: number, dy: number) =>
          Math.sin(((q - 1) / (RIM - 1)) * Math.PI) * (1 + (0.6 * Math.max(0, dx * mx + dy * my)) / (q * r)) * Math.min(1, H[i] / 0.35);
        let moved = 0, weights = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = y * gw + x, dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[i] * 0.28);
          if (q < 1) {
            // down to the glass in the middle, crumbling toward the edge
            const take = H[i] * (q < CORE ? 1 : 1 - ((q - CORE) / (1 - CORE)) ** 2);
            H[i] -= take; moved += take;
          } else if (q < RIM) weights += pile(i, q, dx, dy);
        }
        if (weights > 0 && moved > 0) {
          const share = (moved * 0.45) / weights; // the rest flies off as powder
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const i = y * gw + x, dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[i] * 0.28);
            if (q < 1 || q >= RIM || H[i] <= 0) continue;
            H[i] = Math.min(2.2, H[i] + share * pile(i, q, dx, dy) + (Math.random() < 0.03 ? Math.random() * 0.3 : 0));
          }
        }
        touch(x0, y0, x1, y1);
      };

      /**
       * The falling snow lies down again on rows ya..yb: bare places fill at
       * the rate it falls, piles sink back, both toward the snow as it first
       * lay. Nothing settles round the buttons while one of them is out of
       * place. A band of rows a frame, so no frame has the whole layer to redraw.
       */
      const settle = (ya: number, yb: number, dt: number) => {
        const add = SNOWFALL * dt, sink = 1 - Math.exp(-dt / SINK_S);
        const held = pills.some((pl) => pl.away);
        const ax = Math.max(0, sx0), bx = Math.min(gw - 1, sx1);
        let x0 = gw, y0 = gh, x1 = -1, y1 = -1;
        for (let y = ya; y <= yb; y++) for (let x = ax; x <= bx; x++) {
          const i = y * gw + x, diff = T[i] - H[i];
          if (diff > 0.002) {
            unsettled = true;
            if (held && Z[i]) continue;
            H[i] = Math.min(T[i], H[i] + add);
          } else if (diff < -0.002) {
            unsettled = true;
            H[i] += diff * sink;
          } else continue;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        if (x1 >= x0) paint(x0, y0, x1, y1);
      };

      /**
       * A bit of snow leaves a button at (X, Y), which is moving at (svx, svy)
       * there. (ou, ov) is that spot measured from the button's middle: the
       * bit goes off over the nearest edge, straight off the long sides and
       * fanning round the ends, on top of the velocity the button gave it.
       */
      const throwBit = (X: number, Y: number, svx: number, svy: number, ou: number, ov: number, p: Pose, hw: number, rad: number) => {
        if (reduced || bits.length >= MAX_BITS) return;
        let nu = Math.abs(ou) > hw - rad ? ou - Math.sign(ou) * (hw - rad) : 0, nv = ov || Math.random() - 0.5;
        const turn = (Math.random() - 0.5) * 1.4, co = Math.cos(turn), si = Math.sin(turn);
        [nu, nv] = [nu * co - nv * si, nu * si + nv * co];
        let nx = p.a * nu + p.c * nv, ny = p.b * nu + p.d * nv;
        const nl = Math.hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        const speed = Math.hypot(svx, svy), k = (speed > 520 ? 520 / speed : 1) * FLICK;
        const out = 30 + Math.random() * 95;
        const r = 0.9 + Math.random() ** 2.2 * 3.4;
        bits.push({
          x: X, y: Y, z: 1,
          vx: svx * k + nx * out, vy: svy * k + ny * out,
          vz: 80 + Math.random() * 170 + Math.min(speed, 520) * 0.35, // up off the button, the harder the faster it moved
          r, m: (BIT * KEEP * r * r) / 4.9, // a few clumps, a lot of specks
        });
      };

      /**
       * A button moved from pose p0 to p1 in dt. Snow cannot ride on it: each
       * cell of the layer lying on it comes loose by how far the button moved
       * under it, and leaves with the button's own velocity at that spot.
       */
      const flick = (pl: Pill, p0: Pose, p1: Pose, dt: number) => {
        let far = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < 4; k++) {
          const u = k & 1 ? p1.w : 0, v = k & 2 ? p1.h : 0;
          const X = p1.a * u + p1.c * v + p1.tx, Y = p1.b * u + p1.d * v + p1.ty;
          far = Math.max(far, Math.hypot(X - (p0.a * u + p0.c * v + p0.tx), Y - (p0.b * u + p0.d * v + p0.ty)));
          x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
        }
        const det = p1.a * p1.d - p1.b * p1.c;
        if (far < STILL || !det) return false;
        const hw = p1.w / 2, hh = p1.h / 2, rad = Math.min(pl.rad, hw, hh);
        const gx0 = Math.max(1, Math.floor((x0 - EDGE) / CELL) + 1), gx1 = Math.min(gw - 2, Math.floor((x1 + EDGE) / CELL) + 1);
        const gy0 = Math.max(1, Math.floor((y0 - EDGE) / CELL) + 1), gy1 = Math.min(gh - 2, Math.floor((y1 + EDGE) / CELL) + 1);
        if (gx0 > gx1 || gy0 > gy1) return true;
        for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
          const i = gy * gw + gx;
          if (H[i] < 0.004) continue;
          const X = (gx - 0.5) * CELL, Y = (gy - 0.5) * CELL;
          // where this cell is on the button
          const u = (p1.d * (X - p1.tx) - p1.c * (Y - p1.ty)) / det, v = (p1.a * (Y - p1.ty) - p1.b * (X - p1.tx)) / det;
          const qx = Math.abs(u - hw) - (hw - rad), qy = Math.abs(v - hh) - (hh - rad);
          const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad + (E[i] - 0.5) * 4; // < 0 on it, unevenly
          if (dist > EDGE) continue;
          // and how far that spot of the button has moved since the last frame
          const dx = X - (p0.a * u + p0.c * v + p0.tx), dy = Y - (p0.b * u + p0.d * v + p0.ty);
          const moved = Math.hypot(dx, dy);
          if (moved < STILL) continue;
          // all of it from the button itself, less and less of the layer hanging over its edge
          const grip = Math.min(1, (EDGE - dist) / (EDGE * 2));
          const take = H[i] * (1 - Math.exp((-moved * grip * grip) / LOOSE));
          H[i] -= take;
          pl.acc += take;
          if (pl.acc >= BIT) { pl.acc -= BIT; throwBit(X, Y, dx / dt, dy / dt, u - hw, v - hh, p1, hw, rad); }
        }
        touch(gx0, gy0, gx1, gy1);
        return true;
      };

      /** follow the buttons while they may be moving */
      const watch = (now: number, dt: number) => {
        const cr = canvas.getBoundingClientRect();
        for (const pl of pills) {
          const pose = poseOf(pl, cr);
          if (pl.prev && flick(pl, pl.prev, pose, dt)) watchUntil = Math.max(watchUntil, now + 350);
          pl.prev = pose;
          pl.away = displaced(pose);
        }
      };

      /** a bit comes down: part of it stays as a small lump on the snow there, but not on a button */
      const land = (b: Bit) => {
        const gx = Math.floor(b.x / CELL) + 1, gy = Math.floor(b.y / CELL) + 1;
        if (gx < 2 || gy < 2 || gx > gw - 3 || gy > gh - 3) return;
        const i = gy * gw + gx;
        if (B[i] > 0.4) return;
        const wide = b.r > 2.4; // a clump spreads, a speck stays where it fell
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const k = ox && oy ? (wide ? 0.0625 : 0) : ox || oy ? 0.125 : wide ? 0.25 : 0.5;
          if (k) H[i + oy * gw + ox] = Math.min(2.2, H[i + oy * gw + ox] + b.m * k);
        }
        touch(gx - 1, gy - 1, gx + 1, gy + 1);
      };

      /** the snow in the air: gravity pulls it down, the air slows it, and it lands */
      const fly = (dt: number) => {
        const drag = Math.exp(-DRAG * dt);
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i];
          b.vz = (b.vz - GRAVITY * dt) * drag;
          b.vx *= drag; b.vy *= drag;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          if (b.z > 0) continue;
          land(b);
          bits[i] = bits[bits.length - 1];
          bits.pop();
        }
      };

      // ---- the loop: strokes, moving buttons, snow in the air, falling flakes, and now and then the settling ----
      let last: { x: number; y: number } | null = null;
      const pending: number[] = [];
      let raf = 0, prev = 0, settleAt = 0, visible = true, airDrawn = false;
      const falling = () => !reduced && !pausedRef.current && visible && !document.hidden;

      const frame = (now: number) => {
        raf = 0;
        const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
        prev = now;
        dx0 = dy0 = Infinity; dx1 = dy1 = -Infinity;

        // strokes since the last frame
        for (let k = 0; k < pending.length; k += 2) {
          const x = pending[k], y = pending[k + 1];
          if (!last) { last = { x, y }; continue; }
          const dx = x - last.x, dy = y - last.y, len = Math.hypot(dx, dy);
          if (len > 400) { last = { x, y }; continue; } // a jump, not a stroke
          const steps = Math.max(1, Math.ceil(len / (BRUSH * 0.3)));
          const mx = len ? dx / len : 0, my = len ? dy / len : 0;
          for (let s = 1; s <= steps; s++) plow(last.x + (dx * s) / steps, last.y + (dy * s) / steps, mx, my);
          last = { x, y };
        }
        pending.length = 0;

        // the buttons, while they may be moving, and the snow they threw
        if (pills.length && now < watchUntil) watch(now, dt);
        if (bits.length) fly(dt);

        if (dx0 <= dx1) paint(dx0, dy0, dx1, dy1);

        // the falling snow covers what was moved: a pass a few times a second, a band of rows a frame;
        // nothing falls, nothing covers
        const snowing = falling();
        if (snowing && tracks) {
          if (sweepY > sy1 && now >= settleAt) {
            sweepDt = settleAt ? Math.min(1, (now - settleAt) / 1000 + 0.4) : 0.4;
            settleAt = now + 400;
            sweepY = Math.max(0, sy0);
            unsettled = false;
          }
          if (sweepY <= sy1) {
            settle(sweepY, Math.min(gh - 1, sy1, sweepY + BAND - 1), sweepDt);
            sweepY += BAND;
            if (sweepY > sy1 && !unsettled) { tracks = false; sx0 = sy0 = Infinity; sx1 = sy1 = -Infinity; }
          }
        }

        // everything in the air
        if (snowing || bits.length || airDrawn) {
          fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fctx.clearRect(0, 0, cssW, cssH);
          fctx.globalCompositeOperation = 'source-over';
          if (snowing) {
            const t = now / 1000;
            // glints on the lying snow: brief flashes, only where it lies deep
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
            // the falling flakes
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
          }
          // the thrown snow: each bit's shadow on the snow under it, pulling in as it comes down, then the bits
          for (const b of bits) {
            const lift = Math.min(1, b.z / 36), s = b.r * (2.6 + lift * 2.2);
            fctx.globalAlpha = 0.22 * (1 - lift * 0.6);
            fctx.drawImage(shadowImg, b.x + b.z * 0.3 - s / 2, b.y + b.z * 0.42 - s / 2, s, s);
          }
          fctx.globalAlpha = 1;
          for (const b of bits) {
            const s = b.r * 3.4;
            fctx.drawImage(sprites[b.r > 3 ? 1 : 0], b.x - s / 2, b.y - b.z - s / 2, s, s);
          }
          airDrawn = snowing || bits.length > 0;
        }

        if (snowing || bits.length || now < watchUntil) schedule();
        else prev = 0;
      };
      const schedule = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
      wakeRef.current = schedule;

      // the section it lies in, and the page that slides over it (styles/scroll.css)
      const section = canvas.closest('section'), over = section?.nextElementSibling;
      const onMove = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        const low = Math.min(r.height, over ? over.getBoundingClientRect().top - r.top : Infinity); // under the page nothing plows
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of evs.length ? evs : [e]) {
          const x = ev.clientX - r.left, y = ev.clientY - r.top;
          if (x < -BRUSH || y < -BRUSH || x > r.width + BRUSH || y > low + BRUSH) { last = null; continue; }
          pending.push(x, y);
        }
        if (pending.length) schedule();
      };
      const onLeave = () => { last = null; };
      const onUp = (e: PointerEvent) => { if (e.pointerType !== 'mouse') last = null; };
      const onVis = () => { prev = 0; schedule(); };
      // something may be about to move a button: watch them for a moment
      const stir = () => { watchUntil = performance.now() + 700; schedule(); };

      let resizeTimer = 0;
      const onResize = () => {
        clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          const r = canvas.getBoundingClientRect();
          if (Math.abs(r.width - cssW) > 2 || Math.abs(r.height - cssH) > 40) { build(); schedule(); } // the phone's bar coming and going is not a resize
        }, 200);
      };

      // nothing falls while the drum is out of sight
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; prev = 0; schedule(); });
      io.observe(section?.querySelector('[data-open]') ?? canvas);
      // a button that changes size (another language) lies differently under the snow
      const ro = new ResizeObserver(() => {
        if (roots.some((root) => rootSize.get(root) !== root.offsetWidth + 'x' + root.offsetHeight)) { build(); schedule(); }
      });

      build();
      if (!lite) canvas.style.opacity = '1';
      fall.style.opacity = '1';
      frost.style.opacity = '1';
      if (reduced) { canvas.style.transition = 'none'; fall.style.transition = 'none'; frost.style.transition = 'none'; }
      schedule();
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('resize', onResize);
      // the plow and the buttons under the snow: only where snow lies
      if (!lite) {
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onUp, { passive: true });
        window.addEventListener('pointercancel', onLeave, { passive: true });
        document.documentElement.addEventListener('pointerleave', onLeave);
        for (const root of roots) {
          ro.observe(root);
          for (const ev of STIR) root.addEventListener(ev, stir, { passive: true });
        }
      }
      cleanup = () => {
        cancelAnimationFrame(raf);
        clearTimeout(resizeTimer);
        io.disconnect();
        ro.disconnect();
        wakeRef.current = () => {};
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onLeave);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('resize', onResize);
        for (const root of roots) for (const ev of STIR) root.removeEventListener(ev, stir);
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
