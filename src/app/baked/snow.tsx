import { useEffect, useRef } from 'react';
import { useMotionPause } from './shell';
import { createSnowGL, type SnowGL } from './snow-gl';

/*
 * Winter on the home drum: snow falls, and it has gathered round the edges
 * of the window, deepest along the bottom. The middle stays open, so the work
 * is seen, with only a few loose grains and thin patches over it.
 *
 * The pointer plows through it: the path clears down to the glass, the snow
 * piles up along its edges and some of it is kicked up as powder.
 *
 * Snow has settled on the call buttons too. It cannot ride on a button that
 * moves: when one leans or rises, the layer lying on it comes loose by how
 * far the button moved under it, leaves with the button's own velocity at
 * that spot, flies, falls and lands around it.
 *
 * The falling snow slowly lays back what was moved, never more than there
 * was, so it does not close over the work.
 *
 * Here is where the snow lies: a depth for each cell of CELL css px. How it
 * looks, grain by grain, is snow-gl.ts. Only what changed is drawn again.
 * What is in the air is a second canvas, and a third, under the snow, holds
 * the frost on the glass. None of them takes pointer events: the drum, its
 * tiles and the buttons work as before. "Pause motion" and reduced motion
 * stop the falling snow; the plow still works. It all ends after SNOW_UNTIL.
 *
 * A touch screen has nothing to plow with (a finger scrolls the page), so it
 * gets the falling snow and the frost only. So does a browser without WebGL 2.
 */

/** the last moment of the season: Old New Year, 14 January, in Tbilisi */
const SNOW_UNTIL = Date.UTC(2027, 0, 14, 20, 0, 0);

const CELL = 3; // css px per grid cell
const BRUSH = 40; // plow radius, css px
const CORE = 0.72; // the part of it that clears to the glass in one pass
const RIM = 1.5; // the moved snow piles up out to this many radii
const SNOWFALL = 1 / 220; // depth the falling snow lays down per second (1 is a full layer)
const SINK_S = 90; // time constant of piles sinking back
const BAND = 24; // rows of cells the falling snow is laid on in one frame
const POWDER = 0.035; // bits kicked up for each cell of snow the plow moves

// snow thrown off a moving button
const STILL = 0.06; // css px a frame: less than this is not movement
const LOOSE = 1.6; // css px a button has to move for most of the snow on it to come loose
const EDGE = 3; // css px the layer on a button reaches past its edge
const FLICK = 1.5; // the snow leaves a little faster than the button moves: it is flicked, not carried
const BIT = 0.8; // snow in one bit thrown off a button, in cells of full depth
const LUMP = 0.14; // what a bit of 1 css px leaves where it lands, by the square of its size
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
 * A falling flake: a loose clump of tiny ones, no two alike. The parts away from
 * the light are drawn first and greyer, which is what makes a white flake show
 * in front of snow and white paper. blur: how far out of focus it is.
 */
function flakeSprite(dpr: number, blur: number, bare: boolean) {
  const n = Math.round(40 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const m = n / 2;
  const parts = Array.from({ length: 11 + ((Math.random() * 8) | 0) }, () => {
    const a = Math.random() * 6.283, d = Math.random() ** 0.8 * 0.3 * n;
    return { x: m + Math.cos(a) * d, y: m + Math.sin(a) * d * (0.7 + Math.random() * 0.3), r: (0.05 + Math.random() * 0.085) * n * (1 + blur) };
  });
  const dot = (x: number, y: number, r: number, rgb: string, a: number) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${rgb},${a})`);
    grd.addColorStop(0.55 - blur * 0.25, `rgba(${rgb},${a * 0.8})`);
    grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  };
  const soft = 1 - blur * 0.72;
  for (const p of parts) dot(p.x + 0.03 * n, p.y + 0.04 * n, p.r * 1.15, bare ? '186,198,218' : '172,184,204', 0.5 * soft);
  for (const p of parts) dot(p.x, p.y, p.r, bare ? '238,242,248' : '255,255,255', 0.95 * soft);
  return c;
}

/** a breath of powder, or (dark) the shadow a flying bit casts on what is under it */
function puffSprite(dpr: number, rgb: string) {
  const n = Math.round(32 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  grd.addColorStop(0, `rgba(${rgb},0.8)`);
  grd.addColorStop(0.4, `rgba(${rgb},0.35)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, n, n);
  return c;
}

/**
 * Frost on the glass: a breath of white from the edges, made of tiny splinters of
 * ice lying every way, crowded at the border and in the corners, few further in.
 * Drawn once per size.
 */
function drawFrost(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, seed: number) {
  let rs = seed * 9301 + 49297;
  const rnd = () => ((rs = (rs * 9301 + 49297) % 233280) / 233280);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const scale = Math.max(0.6, Math.min(1.1, Math.min(w, h) / 800));
  const band = 46 * scale;
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, band, 0, 0, w, band], [0, h, 0, h - band, 0, h - band, w, band], [0, 0, band, 0, 0, 0, band, h], [w, 0, w - band, 0, w - band, 0, band, h]]) {
    const grd = g.createLinearGradient(x0, y0, x1, y1);
    grd.addColorStop(0, 'rgba(238,242,247,0.6)'); grd.addColorStop(0.35, 'rgba(241,245,249,0.22)'); grd.addColorStop(1, 'rgba(244,247,250,0)');
    g.fillStyle = grd; g.fillRect(rx, ry, rw, rh);
  }
  const perim = 2 * (w + h), light = [new Path2D(), new Path2D(), new Path2D()], shade = new Path2D();
  for (let i = Math.round(perim * 5.5); i > 0; i--) {
    const d = rnd() * perim;
    let x: number, y: number, ix = 0, iy = 0, along: number;
    if (d < w) { x = d; y = 0; iy = 1; along = x / w; }
    else if (d < w + h) { x = w; y = d - w; ix = -1; along = y / h; }
    else if (d < 2 * w + h) { x = d - w - h; y = h; iy = -1; along = x / w; }
    else { x = 0; y = d - 2 * w - h; ix = 1; along = y / h; }
    const corner = Math.max(0, 1 - Math.min(along, 1 - along) * 6);
    // how far the frost has crept in here: uneven, further in the corners
    const reach = (14 + vnoise(d / 60, 1, seed + 21) * 52 + vnoise(d / 17, 2, seed + 22) * 16 + corner * corner * 70) * scale;
    const inn = rnd() ** 2.1 * reach, a = rnd() * 6.283, len = 0.4 + rnd() ** 3 * 2.8;
    x += ix * inn; y += iy * inn;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len, p = light[inn > reach * 0.6 ? 0 : 1 + ((rnd() * 2) | 0)];
    p.moveTo(x, y); p.lineTo(x + dx, y + dy);
    if (i % 3 === 0) { shade.moveTo(x + 0.6, y + 0.7); shade.lineTo(x + dx + 0.6, y + dy + 0.7); }
  }
  g.lineCap = 'round'; g.lineWidth = 0.6;
  g.strokeStyle = 'rgba(128,146,174,0.17)'; g.stroke(shade); // seen on white paper too
  light.forEach((p, k) => { g.strokeStyle = `rgba(255,255,255,${0.35 + k * 0.25})`; g.stroke(p); });
}

type Flake = { x: number; y: number; s: number; vy: number; sway: number; ph: number; w: number; near: number; k: number; rot: number; vr: number };
/** a bit of snow in the air: (x, y) is the place on the snow under it, z how high it is */
type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; k: number; rot: number };
/** powder hanging in the air for a moment */
type Puff = { x: number; y: number; vx: number; vy: number; r: number; t: number };
/**
 * Where a button is. A point (u, v) of it, measured from its top left
 * corner, is at (a·u + c·v + tx, b·u + d·v + ty) on the canvas, in css px;
 * (rx, ry) is where that corner stands when nothing moves the button.
 */
type Pose = { a: number; b: number; c: number; d: number; tx: number; ty: number; w: number; h: number; rx: number; ry: number };
type Pill = { el: HTMLElement; root: HTMLElement; mover: HTMLElement | null; rad: number; prev: Pose | null; acc: number; away: boolean; box: [number, number, number, number]; up: Float32Array };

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
    let lite = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    let alive = true;
    let cleanup = () => {};

    // after the drum has its first pictures, so the snow never delays them
    ready().then(() => {
      if (!alive) return;
      let snow: SnowGL | null = lite ? null : createSnowGL(canvas);
      if (!snow) lite = true;
      const fctx = fall.getContext('2d');
      const xctx = frost.getContext('2d');
      if (!fctx || !xctx) return;

      const seed = (Math.random() * 1000) | 0;
      let dpr = 1, cssW = 0, cssH = 0, gw = 0, gh = 0;
      let H = new Float32Array(0), T = new Float32Array(0); // the snow now, and the snow as it first lay
      let O = new Float32Array(0); // how high the thing under the snow stands, css px
      let M = new Float32Array(0); // how freshly the snow was moved: such snow is lumpy
      const sdpr = Math.min(2, window.devicePixelRatio || 1);
      const sharp = Array.from({ length: 7 }, () => flakeSprite(sdpr, 0, lite));
      const soft = Array.from({ length: 3 }, () => flakeSprite(sdpr, 1, lite));
      const shadowImg = puffSprite(sdpr, '40,52,74');
      const puffImg = puffSprite(sdpr, '255,255,255');
      let flakes: Flake[] = [];
      let bits: Bit[] = [];
      let puffs: Puff[] = [];
      let E = new Float32Array(0); // a fixed unevenness, so the plow's edge crumbles
      let R = new Float32Array(0); // the grains that stay stuck to the glass after the plow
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

      /** the nearer a flake, the bigger, the faster past and the more out of focus; most are far */
      const newFlake = (top: boolean): Flake => {
        const near = Math.random() ** 2.6;
        const s = 2 + near * 15;
        return {
          near, k: (Math.random() * 21) | 0, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2.4,
          x: Math.random() * (cssW + 160) - 80,
          y: top ? -20 - Math.random() * 60 : Math.random() * cssH,
          s, vy: 34 + near * 150 + Math.random() * 22, sway: 5 + Math.random() * 12 + near * 10, ph: Math.random() * 6.28, w: 0.5 + Math.random() * 1.1,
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
        flakes = Array.from({ length: Math.round(lite ? Math.min(120, Math.max(44, (cssW * cssH) / 7000)) : Math.min(230, Math.max(80, (cssW * cssH) / 6200))) }, () => newFlake(false));
        drawFrost(xctx, cssW, cssH, dpr, seed);
        if (lite || !snow) return;
        gw = Math.ceil(cssW / CELL) + 2; gh = Math.ceil(cssH / CELL) + 2;
        H = new Float32Array(gw * gh); T = new Float32Array(gw * gh); O = new Float32Array(gw * gh); M = new Float32Array(gw * gh); R = new Float32Array(gw * gh);
        const u = Math.max(0.7, Math.min(1.25, Math.min(cssW, cssH) / 820));
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
          const px = x * CELL, py = y * CELL, i = y * gw + x;
          const roll = fbm(px / 230, py / 230, seed), lump = fbm(px / 46, py / 46, seed + 5);
          // how far in the snow has crept from each side: a bank along the bottom, climbing up the sides into the corners
          const reach = 0.35 + roll * 1.3;
          const bank = Math.max(
            1 - (cssH - py) / (82 * u * reach),
            1 - Math.min(px, cssW - px) / Math.max(1, 112 * u * reach * (py / cssH) ** 2.4) - Math.max(0, 0.42 - py / cssH) * 6,
          );
          let h = bank > -0.6 ? Math.max(0, bank + 0.12) ** 0.75 * 1.25 + Math.max(0, bank + 0.6) * 0.1 : 0;
          h *= 0.7 + roll * 0.36 + lump * 0.26;
          h += Math.max(0, roll * 0.6 + lump * 0.4 - 0.56) * 0.9; // thin patches out on the glass
          T[i] = H[i] = h > 0.02 ? h : 0;
          R[i] = Math.max(0, vnoise(px / 11, py / 11, seed + 8) - 0.62) * 0.42;
        }
        // the things marked data-snow-bury stand up from the glass, and snow has settled on them, most along the top
        B = new Float32Array(gw * gh); Z = new Uint8Array(gw * gh);
        pills = [];
        for (const root of roots) {
          rootSize.set(root, root.offsetWidth + 'x' + root.offsetHeight);
          const inner = root.querySelectorAll<HTMLElement>('a, button');
          for (const el of inner.length ? Array.from(inner) : [root]) {
            const pl: Pill = { el, root, mover: null, rad: 0, prev: null, acc: 0, away: false, box: [0, 0, 0, 0], up: new Float32Array(0) };
            const pose = poseOf(pl, r);
            if (pose.w < 2 || pose.h < 2) continue; // not shown at this width
            const hw = pose.w / 2, hh = pose.h / 2;
            const rad = (pl.rad = Math.min(hw, hh, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
            pl.prev = pose; pl.away = displaced(pose);
            pills.push(pl);
            const bx = pose.rx + hw, by = pose.ry + hh; // its middle, where it rests
            const x0 = Math.max(0, Math.floor((bx - hw - 28) / CELL) + 1), x1 = Math.min(gw - 1, Math.ceil((bx + hw + 28) / CELL) + 1);
            const y0 = Math.max(0, Math.floor((by - hh - 28) / CELL) + 1), y1 = Math.min(gh - 1, Math.ceil((by + hh + 28) / CELL) + 1);
            pl.box = [x0, y0, x1, y1]; pl.up = new Float32Array(Math.max(0, (x1 - x0 + 1) * (y1 - y0 + 1)));
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const qx = Math.abs((x - 0.5) * CELL - bx) - (hw - rad), qy = Math.abs((y - 0.5) * CELL - by) - (hh - rad);
              const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad; // < 0 inside
              const i = y * gw + x;
              const vy = ((y - 0.5) * CELL - by) / hh, px = x * CELL, py = y * CELL;
              // a rounded edge, then flat
              const edge = Math.min(1, Math.max(0, -dist / Math.min(12, rad || 12)));
              if (dist < 0) O[i] = pl.up[(y - y0) * (x1 - x0 + 1) + x - x0] = (4 + Math.min(5, hh * 0.25)) * Math.sqrt(1 - (1 - edge) ** 2);
              // the cap: deep on the upper edge, only grains over the words
              const cap = Math.max(0, 1 - (vy + 1) / (0.3 + fbm(px / 26, 3, seed + 12) * 0.62)), over = Math.min(1, Math.max(0, (5 - dist) / 5));
              const lie = (cap ** 0.7 * 0.95 + Math.max(0, fbm(px / 15, py / 15, seed + 14) - 0.42) * 0.42) * over;
              if (dist < 5) T[i] = H[i] = vy < 0 || dist < 0 ? Math.max(dist < 0 ? 0 : T[i], lie) : T[i];
              B[i] = Math.max(B[i], Math.min(1, Math.max(0, (2 - dist) / 4)));
              if (dist < 26) Z[i] = 1;
            }
          }
        }
        E = new Float32Array(gw * gh);
        for (let i = 0; i < E.length; i++) E[i] = vnoise((i % gw) * 0.4, Math.floor(i / gw) * 0.4, seed + 9) * 0.7 + hash(i, 3, seed) * 0.3;
        bits = []; puffs = [];
        tracks = unsettled = false;
        sx0 = sy0 = Infinity; sx1 = sy1 = -Infinity;
        sweepY = Infinity;
        snow.size(fall.width, fall.height, dpr, gw, gh, CELL);
        snow.paint(H, O, M, 0, 0, gw - 1, gh - 1);
      };

      /** put a bit of snow in the air */
      const toss = (x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number) => {
        if (reduced || bits.length >= MAX_BITS) return;
        bits.push({ x, y, z, vx, vy, vz, r, k: (Math.random() * 7) | 0, rot: Math.random() * 6.28 });
      };
      const puff = (x: number, y: number, vx: number, vy: number, r: number) => {
        if (!reduced && puffs.length < 60) puffs.push({ x, y, vx, vy, r, t: 0 });
      };

      let kicked = 0; // snow moved that has not yet gone up as powder
      /** one stamp of the plow at (px, py) css, moving along (mx, my) at a speed */
      const plow = (px: number, py: number, mx: number, my: number, speed: number) => {
        const cx = px / CELL + 0.5, cy = py / CELL + 0.5, r = BRUSH / CELL, rim = r * RIM;
        const x0 = Math.max(2, Math.floor(cx - rim)), x1 = Math.min(gw - 3, Math.ceil(cx + rim));
        const y0 = Math.max(2, Math.floor(cy - rim)), y1 = Math.min(gh - 3, Math.ceil(cy + rim));
        if (x0 > x1 || y0 > y1) return;
        // the pile along the edge: most of it ahead of the plow, and only where snow still lies, so cleared glass stays clear
        const pile = (i: number, q: number, dx: number, dy: number) =>
          Math.sin(((q - 1) / (RIM - 1)) * Math.PI) * (0.35 + E[i] * 1.3) * (1 + (0.6 * Math.max(0, dx * mx + dy * my)) / (q * r)) * Math.min(1, H[i] / 0.35);
        let moved = 0, weights = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = y * gw + x, dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[i] * 0.28);
          if (q < 1) {
            // down to the glass in the middle, crumbling toward the edge
            const all = q < CORE ? 1 : 1 - ((q - CORE) / (1 - CORE)) ** 2;
            const take = Math.max(0, H[i] - R[i]) * all + Math.min(H[i], R[i]) * 0.06; // a few grains stick, until they are gone over again
            H[i] -= take; moved += take;
          } else if (q < RIM) weights += pile(i, q, dx, dy);
        }
        if (weights > 0 && moved > 0) {
          const share = (moved * 0.45) / weights; // the rest flies off as powder
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const i = y * gw + x, dx = x - cx, dy = y - cy, q = (Math.sqrt(dx * dx + dy * dy) / r) * (0.86 + E[i] * 0.28);
            if (q < 1 || q >= RIM || H[i] <= 0) continue;
            const add = share * pile(i, q, dx, dy);
            H[i] = Math.min(2, H[i] + add);
            M[i] = Math.min(1, M[i] + add * 5);
          }
        }
        // the faster the stroke, the more powder it kicks up, ahead and to the sides
        for (kicked += moved * POWDER * Math.min(1, speed / 500); kicked >= 1; kicked--) {
          const side = Math.random() < 0.5 ? -1 : 1, off = BRUSH * (0.5 + Math.random() * 0.5), v = Math.min(speed, 1400);
          const nx = -my * side, ny = mx * side, out = 20 + Math.random() * 90 + v * 0.08;
          const x = px + nx * off + mx * 10, y = py + ny * off + my * 10;
          toss(x, y, 1, mx * v * (0.1 + Math.random() * 0.22) + nx * out, my * v * (0.1 + Math.random() * 0.22) + ny * out, 50 + Math.random() * 130 + v * 0.05, 0.6 + Math.random() ** 3 * 2.6);
          if (Math.random() < 0.1) puff(x, y, mx * v * 0.12 + nx * 30, my * v * 0.12 + ny * 30, 9 + Math.random() * 12);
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
          if (M[i] > 0) { M[i] = Math.max(0, M[i] - add * 1.5); unsettled = true; }
          if (diff > 0.002) {
            unsettled = true;
            if (held && Z[i]) continue;
            H[i] = Math.min(T[i], H[i] + add);
          } else if (diff < -0.002) {
            unsettled = true;
            H[i] += diff * sink;
          } else if (!M[i]) continue;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        if (x1 >= x0) snow?.paint(H, O, M, x0, y0, x1, y1);
      };

      /**
       * A bit of snow leaves a button at (X, Y), which is moving at (svx, svy)
       * there. (ou, ov) is that spot measured from the button's middle: the
       * bit goes off over the nearest edge, straight off the long sides and
       * fanning round the ends, on top of the velocity the button gave it.
       */
      const throwBit = (X: number, Y: number, svx: number, svy: number, ou: number, ov: number, p: Pose, hw: number, rad: number) => {
        let nu = Math.abs(ou) > hw - rad ? ou - Math.sign(ou) * (hw - rad) : 0, nv = ov || Math.random() - 0.5;
        const turn = (Math.random() - 0.5) * 1.4, co = Math.cos(turn), si = Math.sin(turn);
        [nu, nv] = [nu * co - nv * si, nu * si + nv * co];
        let nx = p.a * nu + p.c * nv, ny = p.b * nu + p.d * nv;
        const nl = Math.hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        const speed = Math.hypot(svx, svy), k = (speed > 520 ? 520 / speed : 1) * FLICK;
        const out = 30 + Math.random() * 95;
        toss(X, Y, 4, svx * k + nx * out, svy * k + ny * out,
          80 + Math.random() * 170 + Math.min(speed, 520) * 0.35, // up off the button, the harder the faster it moved
          0.6 + Math.random() ** 2.6 * 2.9); // a few clumps, a lot of specks
        if (Math.random() < 0.05) puff(X, Y, svx * 0.3 + nx * out * 0.5, svy * 0.3 + ny * out * 0.5, 8 + Math.random() * 10);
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
          const away = displaced(pose);
          if (away !== pl.away) {
            // it stands here again, or no more: so does what it does to the light
            const [x0, y0, x1, y1] = pl.box;
            for (let y = y0, j = 0; y <= y1; y++) for (let x = x0; x <= x1; x++, j++) if (pl.up[j]) O[y * gw + x] = away ? 0 : pl.up[j];
            touch(x0, y0, x1, y1);
          }
          pl.away = away;
        }
      };

      /** a bit comes down: part of it stays as a small lump on the snow there, but not on a button */
      const land = (b: Bit) => {
        const gx = Math.floor(b.x / CELL) + 1, gy = Math.floor(b.y / CELL) + 1;
        if (gx < 2 || gy < 2 || gx > gw - 3 || gy > gh - 3) return;
        const i = gy * gw + gx;
        if (B[i] > 0.4) return;
        if (b.r < 1) return; // powder: nothing to see where it comes down
        const m = LUMP * b.r * b.r, wide = b.r > 2; // a clump spreads, a speck stays where it fell
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const k = ox && oy ? (wide ? 0.0625 : 0) : ox || oy ? 0.125 : wide ? 0.25 : 0.5;
          if (k) { const j = i + oy * gw + ox; H[j] = Math.min(2, H[j] + m * k); M[j] = 1; }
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
        for (let i = puffs.length - 1; i >= 0; i--) {
          const p = puffs[i];
          p.t += dt / 0.8;
          p.vx *= drag; p.vy *= drag;
          p.x += p.vx * dt; p.y += (p.vy + 10) * dt;
          if (p.t >= 1) { puffs[i] = puffs[puffs.length - 1]; puffs.pop(); }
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
          for (let s = 1; s <= steps; s++) plow(last.x + (dx * s) / steps, last.y + (dy * s) / steps, mx, my, len / dt);
          last = { x, y };
        }
        pending.length = 0;

        // the buttons, while they may be moving, and the snow they threw
        if (pills.length && now < watchUntil) watch(now, dt);
        if (bits.length || puffs.length) fly(dt);

        if (dx0 <= dx1) snow?.paint(H, O, M, dx0, dy0, dx1, dy1);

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
        if (snowing || bits.length || puffs.length || airDrawn) {
          fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fctx.clearRect(0, 0, cssW, cssH);
          fctx.globalCompositeOperation = 'source-over';
          if (snowing) {
            const t = now / 1000;
            // the wind: one gust for all, felt more by what is near
            const gust = Math.sin(t * 0.23) * 16 + Math.sin(t * 0.61 + 1.3) * 9 + 8;
            for (let i = 0; i < flakes.length; i++) {
              const f = flakes[i];
              f.y += f.vy * dt;
              f.x += gust * (0.4 + f.near * 1.8) * dt;
              f.rot += f.vr * dt;
              // it does not swing like a pendulum: two uneven sways, and it slips as it turns
              const x = f.x + Math.sin(t * f.w + f.ph) * f.sway + Math.sin(t * f.w * 2.3 + f.ph * 1.7) * f.sway * 0.35;
              if (f.y > cssH + 20 || x > cssW + 90 || x < -90) { flakes[i] = newFlake(true); continue; }
              const img = f.near > 0.45 ? soft[f.k % 3] : sharp[f.k % 7];
              fctx.globalAlpha = f.near > 0.45 ? 0.75 : 0.6 + Math.min(1, f.near * 4) * 0.4;
              const c = Math.cos(f.rot) * dpr, sn = Math.sin(f.rot) * dpr, z = f.s * 1.35;
              fctx.setTransform(c, sn, -sn, c, x * dpr, f.y * dpr);
              fctx.drawImage(img, -z / 2, -z / 2, z, z);
            }
            fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
          // the thrown snow: each bit's shadow on the snow under it, pulling in as it comes down, then the bits
          for (const b of bits) {
            const lift = Math.min(1, b.z / 36), s = b.r * (2.6 + lift * 2.2);
            fctx.globalAlpha = 0.15 * (1 - lift * 0.6);
            fctx.drawImage(shadowImg, b.x + b.z * 0.3 - s / 2, b.y + b.z * 0.42 - s / 2, s, s);
          }
          for (const p of puffs) {
            const z = p.r * (1.4 + p.t * 2.6);
            fctx.globalAlpha = 0.34 * (1 - p.t) ** 1.6;
            fctx.drawImage(puffImg, p.x - z, p.y - z, z * 2, z * 2);
          }
          fctx.globalAlpha = 1;
          for (const b of bits) {
            const c = Math.cos(b.rot) * dpr, sn = Math.sin(b.rot) * dpr, z = b.r * 2.9;
            fctx.setTransform(c, sn, -sn, c, b.x * dpr, (b.y - b.z) * dpr);
            fctx.drawImage(sharp[b.k], -z / 2, -z / 2, z, z);
          }
          fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          airDrawn = snowing || bits.length > 0 || puffs.length > 0;
        }

        if (snowing || bits.length || puffs.length || now < watchUntil) schedule();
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

      // nothing falls while the drum is scrolled out of sight
      const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; prev = 0; schedule(); });
      io.observe(canvas);
      // a button that changes size (another language) lies differently under the snow
      const ro = new ResizeObserver(() => {
        if (roots.some((root) => rootSize.get(root) !== root.offsetWidth + 'x' + root.offsetHeight)) { build(); schedule(); }
      });

      // the graphics card can take its context back at any time
      const onLost = (e: Event) => { e.preventDefault(); canvas.style.visibility = 'hidden'; snow = null; };
      const onBack = () => { snow = createSnowGL(canvas); if (snow) { build(); canvas.style.visibility = ''; schedule(); } };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onBack);

      if (lite) frost.style.zIndex = '7'; // nothing lies on the glass here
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
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onBack);
        snow?.destroy();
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
      <canvas ref={frostRef} aria-hidden className="pointer-events-none absolute inset-0 z-[3] block h-full w-full" style={{ opacity: 0, transition: 'opacity 3s ease-out' }} />
    </>
  );
}
