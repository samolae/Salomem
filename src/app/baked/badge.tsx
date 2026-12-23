import { useEffect, useRef, type ReactNode } from 'react';
import { T } from './ui';
import { FullWidthName } from './flourish';
import { useI18n } from './i18n';
import { onScrollFeel } from '../lib/soft-scroll';

/*
 * The name badge at the end of every page: a printed card in a clear vinyl
 * holder, on a woven strap. It swings, and it can be taken and thrown.
 *
 * What it is made of is not drawn with gradients. The metal (ferrule, ring,
 * swivel, hook) is modelled and rendered in Cycles; the holder is a computed
 * surface with its rolled edge, weld, slot and wear, lit by the same studio;
 * strap and card stock are woven and pressed textures. They live in
 * public/badge, made by scripts/badge (see the README there).
 *
 * The words are real text between the paper and the plastic. The light on the
 * plastic is drawn live: a long soft light, mirrored by the uneven vinyl, so it
 * slides and bends over the surface as the badge turns (WebGL; without it the
 * holder keeps its still picture).
 */

const W = 248, H = 454; // the badge at full size, css px: the metal on top, the holder from y = 66
const TOP = 66;
const PIVOT = 6; // where the strap holds it, measured from its top
const N = 16, SEG = 15; // the strap: N points, SEG px apart
const STRAP = 70; // half the gap between its two halves where they leave the top
const BAND = 26; // the strap's width
const TILE = 156; // one repeat of its weave, css px
const PX = 3; // pixels of the strap picture for one css px
const FIELD = { w: 660, up: 34, h: 300 }; // the canvas the strap is drawn on, round its anchor

type P = { x: number; y: number; px: number; py: number };

/* ---------- the light on the vinyl ---------- */

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec3 uV; // pixels per css px, height of the canvas in pixels, spare
uniform vec3 uT; // tilt in the picture, twist round its long axis, nod
float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y)-.5;}
float bx(vec2 p,vec2 c,vec2 b,float r){vec2 q=abs(p-c)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float Z(vec2 p){ // the surface, css px of height: soft vinyl never lies flat, and the card inside presses through
  float z=3.0*N(p/vec2(96.,72.)+3.1)+.80*N(p/vec2(37.,45.)+8.7)+.05*N(p/vec2(9.,13.)+2.3);
  z+=1.5*smoothstep(0.,15.,-bx(p,vec2(124.,221.),vec2(115.,158.),10.));
  z+=.75*smoothstep(3.2,-1.6,bx(p,vec2(124.,217.8),vec2(112.,157.8),6.));
  vec2 s=(p-vec2(124.,24.5))/vec2(1.25,1.);
  float a=atan(s.y,s.x),r=length(s);
  z+=.07*(sin(a*7.+1.3)+.6*sin(a*12.3+.4))*exp(-pow((r-24.)/22.,2.))*smoothstep(12.,20.,r); // faint folds where it hangs
  return z;}
float pane(vec2 d,vec2 c,float a,vec2 b,float e){d-=c;float s=sin(a),k=cos(a);d=vec2(k*d.x+s*d.y,-s*d.x+k*d.y);vec2 q=smoothstep(b+e,b-e,abs(d));return q.x*q.y;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uV.y-gl_FragCoord.y)/uV.x;
  float o=bx(p,vec2(124.,193.75),vec2(123.6,193.3),18.);
  float hole=min(bx(p,vec2(124.,24.5),vec2(32.,4.7),4.7),min(length(p-vec2(26.,25.)),length(p-vec2(222.,25.)))-7.6);
  float in_=clamp(.5-o*uV.x,0.,1.)*clamp(.5+hole*uV.x,0.,1.);
  if(in_<=0.){gl_FragColor=vec4(0.);return;}
  const float e=.7;
  vec3 n=normalize(vec3(Z(p-vec2(e,0.))-Z(p+vec2(e,0.)),Z(p-vec2(0.,e))-Z(p+vec2(0.,e)),2.*e));
  float c=cos(uT.x),s=sin(uT.x); n.xy=mat2(c,-s,s,c)*n.xy; // it hangs at an angle
  vec2 g=n.xy+vec2(uT.y,uT.z);
  vec2 d=2.*g*n.z-mat2(c,-s,s,c)*(p-vec2(124.,190.))/560.; // the lights are near: each spot sees them from its own side
  float l=.80*pane(d,vec2(.315,-.10),.42,vec2(.066,.62),.036)+.36*pane(d,vec2(.445,-.10),.42,vec2(.020,.60),.026)
         +.34*pane(d,vec2(-.33,.16),.42,vec2(.060,.50),.05);
  float f=.17+.9*pow(1.-n.z,3.);
  float v=l*f*1.35*in_*(.25+.75*smoothstep(.5,4.5,min(-o,hole))); // the edges keep their line when the light passes, or the plastic would vanish on white
  gl_FragColor=vec4(vec3(v,v*.995,v*.985),0.); // no alpha: light is added to what is under it
}`;

function light(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const uV = gl.getUniformLocation(pr, 'uV'), uT = gl.getUniformLocation(pr, 'uT');
  return {
    draw(k: number, tilt: number, twist: number, nod: number) {
      const w = Math.round(W * k), h = Math.round((H - TOP) * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform3f(uV, w / W, h, 0); gl.uniform3f(uT, tilt, twist, nod);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

/* ---------- the badge ---------- */

export function SwingingBadge({ children }: { children?: ReactNode }) {
  const { tx } = useI18n();
  const stage = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLCanvasElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const shine = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ t: number; s: number; gx: number; gy: number } | null>(null);

  useEffect(() => {
    const st = stage.current, cd = card.current, bc = band.current, sh = shade.current, gc = shine.current;
    const ctx = bc?.getContext('2d');
    if (!st || !cd || !bc || !sh || !gc || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.matchMedia('(max-width: 639px)');
    let size = small.matches ? 0.92 : 1;
    // points 0..N-1 are the strap (0 is pinned at the top), then the badge as one
    // rigid piece from where the strap holds it (N-1) to its lower edge (N)
    let len = (H - PIVOT) * size;
    let ax = st.clientWidth / 2;
    const pts: P[] = Array.from({ length: N + 1 }, (_, i) => {
      const y = i < N ? i * SEG : (N - 1) * SEG + len;
      return { x: ax, y, px: ax, py: y };
    });
    // a gentle push so it is already swinging when it comes into view
    pts[N].px -= reduce ? 0 : 15;
    let raf = 0, visible = false, calm = 0, glow: ReturnType<typeof light> = null, lit = false;
    let tilt = 0, twist = 0, slow = 1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    bc.width = FIELD.w * dpr; bc.height = FIELD.h * dpr;

    const weave = new Image();
    weave.decoding = 'async';
    weave.onload = () => { if (!raf) render(); };

    /** one half of the strap as a smooth line, from the badge up to where it leaves the picture */
    const half = (side: number) => {
      const at = (i: number) => {
        const j = Math.max(0, Math.min(N - 1, i)), k = Math.pow(1 - j / (N - 1), 1.15);
        return [pts[j].x - ax + FIELD.w / 2 + side * STRAP * k, pts[j].y - 30 * k + FIELD.up] as const;
      };
      const line: [number, number][] = [];
      for (let i = N - 1; i > 0; i--) {
        const [x0, y0] = at(i + 1), [x1, y1] = at(i), [x2, y2] = at(i - 1), [x3, y3] = at(i - 2);
        for (let s = 0; s < 4; s++) { // through the points, without a corner at any of them
          const t = s / 4, t2 = t * t, t3 = t2 * t;
          line.push([
            0.5 * (2 * x1 + (x2 - x0) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (3 * x1 - x0 - 3 * x2 + x3) * t3),
            0.5 * (2 * y1 + (y2 - y0) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (3 * y1 - y0 - 3 * y2 + y3) * t3),
          ]);
        }
      }
      line.push(at(0) as [number, number]);
      return line;
    };
    const trace = (line: [number, number][]) => { ctx.beginPath(); line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };

    const strap = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, FIELD.w, FIELD.h);
      if (!weave.complete || !weave.naturalWidth) return;
      const halves = [half(-1), half(1)];
      // its shadow on the wall
      ctx.save();
      ctx.lineWidth = BAND - 4; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000';
      ctx.shadowColor = 'rgba(22,24,34,0.22)'; ctx.shadowBlur = 16 * dpr; ctx.shadowOffsetX = (2000 + 13) * dpr; ctx.shadowOffsetY = 20 * dpr;
      ctx.translate(-2000, 0);
      halves.forEach((l) => { trace(l); ctx.stroke(); });
      ctx.restore();
      halves.forEach((l, h) => {
        if (h) { // the front half lies on the back one and darkens it along its edge
          ctx.save();
          ctx.globalCompositeOperation = 'source-atop';
          ctx.lineWidth = BAND; ctx.strokeStyle = '#000'; ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 7 * dpr; ctx.shadowOffsetX = (2000 - 1.5) * dpr; ctx.shadowOffsetY = 2 * dpr;
          ctx.translate(-2000, 0); trace(l); ctx.stroke();
          ctx.restore();
        }
        // the weave, laid along the line slice by slice. One half reads up, the other down: it is one strap, going round
        let run = 34;
        for (let i = 0; i < l.length - 1; i++) {
          const [x, y] = l[i], [x2, y2] = l[i + 1], d = Math.hypot(x2 - x, y2 - y);
          if (d < 0.01) continue;
          const u = h ? TILE - ((run + d) % TILE) : run % TILE;
          const ux = ((x2 - x) / d) * (h ? -1 : 1), uy = ((y2 - y) / d) * (h ? -1 : 1);
          const [ox, oy] = h ? [x2, y2] : [x, y];
          ctx.setTransform(uy * dpr, -ux * dpr, ux * dpr, uy * dpr, ox * dpr, oy * dpr);
          ctx.drawImage(weave, 0, u * PX, BAND * PX, (d + 2) * PX, -BAND / 2, -1, BAND, d + 2); // each slice reaches under the next, or a bend would open gaps (the picture goes on 6 px past its repeat)
          run += d;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      });
    };

    const render = () => {
      const A = pts[N - 1], B = pts[N];
      const ang = Math.atan2(B.x - A.x, B.y - A.y);
      const turn = ang - tilt; tilt = ang;
      // a badge that swings also turns a little round its strap; that is what makes the light travel
      twist += (Math.max(-0.16, Math.min(0.16, -turn * 5 + ang * 0.22)) - twist) * 0.12;
      const x = A.x - W / 2, y = A.y - PIVOT;
      cd.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${(-ang).toFixed(5)}rad) scale(${size})`;
      sh.style.transform = `translate3d(${(x + 14 + ang * 34).toFixed(2)}px, ${(y + 24).toFixed(2)}px, 0) rotate(${(-ang).toFixed(5)}rad) scale(${size})`;
      strap();
      glow?.draw(size * dpr, -ang, twist, -0.01 + Math.abs(ang) * 0.05);
    };

    const link = (a: P, b: P, l: number, wa: number, wb: number) => {
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
      const diff = (dist - l) / dist / (wa + wb || 1);
      a.x += dx * diff * wa; a.y += dy * diff * wa;
      b.x -= dx * diff * wb; b.y -= dy * diff * wb;
    };
    // move the badge so the spot that was taken sits exactly under the pointer
    const hold = () => {
      const g = drag.current; if (!g) return;
      const A = pts[N - 1], B = pts[N];
      const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
      const tx_ = g.gx + uy * g.s, ty_ = g.gy - ux * g.s; // back from there onto its middle line
      const dx = tx_ - (A.x + (B.x - A.x) * g.t), dy = ty_ - (A.y + (B.y - A.y) * g.t);
      const wa = 1 - g.t, wb = g.t, n = wa * wa + wb * wb || 1;
      A.x += (dx * wa) / n; A.y += (dy * wa) / n;
      B.x += (dx * wb) / n; B.y += (dy * wb) / n;
    };

    const step = () => {
      raf = 0;
      let speed = 0;
      const air = slow < 0.12 ? 0.975 : 0.988; // the last small swings die away sooner, as the strap's own stiffness stops them
      for (let i = 1; i <= N; i++) {
        const p = pts[i];
        const vx = (p.x - p.px) * air, vy = (p.y - p.py) * air;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + (i === N ? 0.7 : 0.45);
      }
      for (let k = 0; k < 24; k++) {
        pts[0].x = ax; pts[0].y = 0;
        for (let i = 0; i < N - 1; i++) link(pts[i], pts[i + 1], SEG, i === 0 ? 0 : 1, 1);
        link(pts[N - 1], pts[N], len, 1, 1);
        hold();
      }
      for (const p of pts) speed = Math.max(speed, Math.abs(p.x - p.px));
      slow += (speed - slow) * 0.05;
      render();
      calm = speed < 0.012 && Math.abs(twist - tilt * 0.22) < 0.002 ? calm + 1 : 0;
      // it stops drawing when it hangs still or is out of sight
      if (drag.current || (visible && !reduce && calm < 30)) raf = requestAnimationFrame(step);
    };
    // the page moves under it: a start or a stop gives it a push, more the further down it hangs; a fast fling hardly more than a calm one
    let was = 0;
    const unfeel = onScrollFeel((v) => {
      const now = 2.8 * Math.tanh(v / 14), push = now - was; was = now;
      if (!visible || drag.current || Math.abs(push) < 0.02) return;
      for (let i = 1; i <= N; i++) pts[i].px += (push * i) / N;
      wake();
    });
    const wake = () => { calm = 0; slow = Math.max(slow, 0.2); if (!raf) raf = requestAnimationFrame(step); };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (!visible) return;
      if (!lit) { lit = true; weave.src = '/badge/strap.webp'; glow = light(gc); } // not before it is about to be seen
      wake();
    }, { rootMargin: '250px 0px' });
    io.observe(st);
    const onResize = () => {
      const dx = st.clientWidth / 2 - ax; ax = st.clientWidth / 2;
      size = small.matches ? 0.92 : 1;
      len = (H - PIVOT) * size;
      pts.forEach((p) => { p.x += dx; p.px += dx; });
      bc.style.left = `${ax - FIELD.w / 2}px`;
      wake();
    };
    bc.style.left = `${ax - FIELD.w / 2}px`;
    window.addEventListener('resize', onResize);

    const local = (e: PointerEvent) => { const r = st.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    // keep the pointer within reach of the strap, so it never stretches
    const reach = (x: number, y: number, t: number) => {
      const max = (N - 1) * SEG * 1.02 + len * t;
      const dx = x - ax, dy = y, d = Math.hypot(dx, dy);
      return d > max ? { x: ax + (dx * max) / d, y: (dy * max) / d } : { x, y };
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      const m = local(e); const A = pts[N - 1], B = pts[N];
      const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
      const rx = m.x - A.x, ry = m.y - A.y;
      drag.current = { t: Math.min(1, Math.max(0, (rx * ux + ry * uy) / len)), s: rx * -uy + ry * ux, gx: m.x, gy: m.y };
      cd.setPointerCapture(e.pointerId);
      cd.style.cursor = 'grabbing';
      wake();
    };
    const move = (e: PointerEvent) => {
      const g = drag.current; if (!g) return;
      const m = local(e); const r = reach(m.x, m.y, g.t);
      g.gx = r.x; g.gy = r.y;
      wake();
    };
    const up = () => { if (!drag.current) return; drag.current = null; cd.style.cursor = 'grab'; wake(); };
    cd.addEventListener('pointerdown', down);
    cd.addEventListener('pointermove', move);
    cd.addEventListener('pointerup', up);
    cd.addEventListener('pointercancel', up);
    cd.addEventListener('lostpointercapture', up);
    render();
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); unfeel(); weave.onload = null; glow?.end(); window.removeEventListener('resize', onResize);
      cd.removeEventListener('pointerdown', down); cd.removeEventListener('pointermove', move);
      cd.removeEventListener('pointerup', up); cd.removeEventListener('pointercancel', up);
      cd.removeEventListener('lostpointercapture', up);
    };
  }, []);

  const ink = { mixBlendMode: 'multiply' } as const;
  return (
    <section aria-label={tx('Salome Mosiava', 'სალომე მოსიავა')} className="relative z-[2] overflow-x-clip pt-0">
      {/* only the sides are cut (no sideways scroll on a phone): downward the badge hangs in front of whatever comes next */}
      <div ref={stage} className="relative mt-16 h-[600px] sm:h-[660px] select-none">
        {/* the badge's own shadow on the wall, soft: it hangs a little in front of it */}
        <div ref={shade} aria-hidden className="pointer-events-none absolute left-0 top-0" style={{ width: W, height: H, transformOrigin: `${W / 2}px ${PIVOT}px`, willChange: 'transform' }}>
          <div className="absolute inset-x-[6px] bottom-[6px] rounded-[26px]" style={{ top: TOP + 4, background: 'rgba(40,66,120,0.17)', filter: 'blur(22px)' }} />
        </div>
        <canvas ref={band} aria-hidden className="pointer-events-none absolute"
          style={{ top: -FIELD.up, width: FIELD.w, height: FIELD.h, maskImage: 'linear-gradient(to bottom, transparent 0, #000 165px)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 165px)' }} />
        {/* a finger that moves up or down over it scrolls the page, sideways it swings the badge */}
        <div ref={card} className="absolute left-0 top-0 touch-pan-y" style={{ width: W, height: H, transformOrigin: `${W / 2}px ${PIVOT}px`, cursor: 'grab', willChange: 'transform' }}>
          {/* the printed card */}
          <div className="absolute inset-x-[12px] bottom-[12px] flex flex-col rounded-[5px] px-5 pt-6 pb-5"
            style={{ top: TOP + 60, background: '#fff url(/badge/paper.webp) 0 0 / 128px 128px', boxShadow: '0 0 0 0.5px rgba(40,66,110,0.14), 0 1px 1.5px rgba(40,66,110,0.16), 1px 3px 8px rgba(40,66,110,0.12)' }}>
            <div className="text-[37px] leading-[0.9] tracking-[-0.02em]" style={{ fontFamily: T.display, fontWeight: 900, ...ink }}>
              <span className="text-[#111]">Salome</span><br /><span className="text-[#ff4306]">Mosiava</span>
            </div>
            <div className="mt-auto" style={ink}>
              <div className="text-[12px] text-[#111]" style={{ fontWeight: 600 }}>{tx('Currently', 'ახლა')}</div>
              <div className="mt-0.5 text-[11.5px] leading-[1.35] text-[#555]">{tx('Freelancing between a few brave brands and one very full sketchbook ;)', 'ფრილანსში, რამდენიმე გაბედულ ბრენდსა და ერთ სავსე სკეჩბუქს შორის ;)')}</div>
              <div className="mt-3 text-[12px] text-[#111]" style={{ fontWeight: 600 }}>{tx('Previously', 'მანამდე')}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[['Scope', '#111'], ['UniLab', '#e5484d'], ['Cubisten', '#4b37d9']].map(([n, c]) => (
                  <span key={n} className="rounded-full px-2 py-[3px] text-[10.5px] leading-none text-white" style={{ fontWeight: 500, background: c }}>{n}</span>
                ))}
              </div>
            </div>
          </div>
          {/* the holder and the metal, in front of it, and the light that travels over them */}
          <img src="/badge/holder.webp" alt="" aria-hidden width={W} height={H + 4} loading="lazy" decoding="async" draggable={false} className="pointer-events-none absolute left-0 top-[-4px] max-w-none" style={{ width: W, height: H + 4 }} />
          <canvas ref={shine} aria-hidden className="pointer-events-none absolute left-0" style={{ top: TOP, width: W, height: H - TOP }} />
        </div>
      </div>
      <FullWidthName />
      {children}
    </section>
  );
}
