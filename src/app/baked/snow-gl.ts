/*
 * How the lying snow looks (snow.tsx decides where it lies).
 *
 * Snow is grains, so it is lit grain by grain, at the screen's own pixels:
 * a tile of packed grains is made once on the graphics card, and every pixel
 * of the layer takes its slope from the drift under it plus the grain on it.
 * Where the layer thins out it does not fade like fog, it breaks up: the
 * tallest grains stay longest. Banks and buttons throw a real shadow, on the
 * snow beside them and on the glass where it is cleared.
 *
 * The depths come in as a small texture, one texel per cell: snow, the height
 * of a thing lying under it, and how freshly the snow there was moved
 * (moved snow is lumpier). Only the changed part is uploaded and drawn again.
 */

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

/** the tile of grains: r height, gb slope, a a number of its own for each grain */
const GRAIN = `#version 300 es
precision highp float;
uniform float uN; // pixels across the tile
uniform float uDpr;
out vec4 o;
const float TILE = 384.; // css px
vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// round grains, one to a cell of size c, some cells empty; it repeats over the tile
vec2 layer(vec2 p, float n, float r0, float r1, float full, float seed){
  float c = TILE / n; vec2 q = p / c, i = floor(q); vec2 best = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 k = i + vec2(x, y); vec3 r = h3(mod(k, n) + seed);
    vec3 r2 = h3(mod(k, n) + seed + 71.7);
    if (r2.x > full) continue;
    vec2 d = (k + r.xy - q) * c;
    float sq = .75 + r2.y * .5; d = vec2(d.x * sq, d.y / sq); // not quite round
    float rad = mix(r0, r1, r.z * r.z);
    float w = max(0., 1. - dot(d, d) / (rad * rad)), h = rad * w * w; // soft shoulders: powder, not beads
    if (h > best.x) best = vec2(h, r2.z);
  }
  return best;
}
vec2 field(vec2 p){
  vec2 a = layer(p, 200., .9, 1.7, .95, 3.), b = layer(p, 96., 1.5, 3.4, .7, 19.), c = layer(p, 36., 2.6, 6.5, .35, 41.);
  float h = a.x * .7 + b.x * .55 + c.x * .3;
  return vec2(h, b.x > .2 ? b.y : a.y);
}
void main(){
  vec2 p = gl_FragCoord.xy / uN * TILE; float e = .5 / uDpr;
  vec2 f = field(p);
  vec2 g = vec2(field(p + vec2(e, 0.)).x - field(p - vec2(e, 0.)).x, field(p + vec2(0., e)).x - field(p - vec2(0., e)).x) / (2. * e);
  o = vec4(clamp(f.x / 3., 0., 1.), clamp(g / 5. + .5, 0., 1.), f.y);
}`;

const SNOW = `#version 300 es
precision highp float;
uniform sampler2D uH, uG;
uniform vec2 uGrid; // cells
uniform vec3 uView; // height in pixels, pixels per css px, css px per cell
uniform float uN;
out vec4 o;
const float DEEP = 10.; // css px of snow in a full layer
const vec2 SUN = vec2(-.592, -.806); // where the light comes from, on the screen
// smooth through the cells: a cubic, in four taps
vec4 cubic(vec2 q){
  vec2 u = q - .5, i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6., w3 = f3 / 6.;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (i - .5 + w1 / g0) / uGrid, b = (i + 1.5 + w3 / g1) / uGrid;
  return (texture(uH, a) * g0.x + texture(uH, vec2(b.x, a.y)) * g1.x) * g0.y
       + (texture(uH, vec2(a.x, b.y)) * g0.x + texture(uH, b) * g1.x) * g1.y;
}
float top(vec4 s){ return s.r * DEEP + s.g; }
float bulk(vec4 s){ return max(0., s.r - .16) * DEEP + s.g; } // what is thick enough to throw a shadow
void main(){
  vec2 px = vec2(gl_FragCoord.x, uView.x - gl_FragCoord.y), p = px / uView.y, q = p / uView.z + 1.;
  vec4 s = cubic(q);
  vec4 g = texture(uG, px / uN);
  vec4 big = texture(uG, mat2(.8, .6, -.6, .8) * px / uN * .31 + .37); // the same grains three times the size: clods
  float moved = clamp(s.b, 0., 1.), h = s.r;

  // which grains are there: all of them where it is deep, the tallest where it is thin
  float grain = g.r * .55 + g.a * .3 + big.r * .35;
  float cov = h < .004 ? 0. : smoothstep(-.05, .05, h * 2.3 - .86 + grain);

  // slope of the drift, and of the grain on it
  float e = 1.3 / uView.z;
  vec2 d = vec2(top(cubic(q + vec2(e, 0.))) - top(cubic(q - vec2(e, 0.))), top(cubic(q + vec2(0., e))) - top(cubic(q - vec2(0., e)))) / (2. * 1.3);
  vec2 gs = (g.gb - .5) * 5., bs = mat2(.8, -.6, .6, .8) * (big.gb - .5) * 5.;
  float thin = smoothstep(0., .3, h);
  d = d / (1. + .35 * length(d)); // light goes into snow and comes out round the corner: steep sides stay soft
  d += gs * mix(.24, .4, moved) + bs * mix(.09, .3, moved) * thin;
  vec3 n = normalize(vec3(-d, 1.));
  float lit = max(0., dot(n, normalize(vec3(SUN * .9, 1.)))) * 1.345; // 1 on the flat

  // the shadow of what stands between here and the sun
  float base = mix(s.g, top(s), cov), dark = 0., jit = g.a * .8;
  for (int i = 1; i <= 10; i++) {
    float t = (float(i) + jit) * (float(i) + jit) * .18 + 1.2;
    dark = max(dark, (bulk(texture(uH, (q + SUN * t / uView.z) / uGrid)) - base - t * .5) / (t * .6 + 2.5));
  }
  dark = smoothstep(0., 1.1, dark);

  float sun = lit * (1. - .6 * dark);
  vec3 c = vec3(.735, .762, .802) + vec3(.215, .195, .163) * sun;
  c *= mix(.965, 1.01, smoothstep(.0, .5, g.r)); // the gaps between grains are darker
  c = min(c, vec3(.965)) + (1. - exp(-max(c - .965, 0.) * 12.)) * .035; // the brightest grains do not burn out
  float a = cov + (1. - cov) * dark * .3;
  o = vec4(c * cov + vec3(.06, .08, .12) * (1. - cov) * dark * .3, a);
}`;

export type SnowGL = {
  /** new size: canvas pixels, pixels per css px, cells */
  size(w: number, h: number, dpr: number, gw: number, gh: number, cell: number): void;
  /** cells x0..x1, y0..y1 changed: send them, and draw what they touch */
  paint(H: Float32Array, O: Float32Array, M: Float32Array, x0: number, y0: number, x1: number, y1: number): void;
  destroy(): void;
};

/** null where there is no WebGL 2, or only a slow software one */
export function createSnowGL(canvas: HTMLCanvasElement): SnowGL | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const program = (frag: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('snow:', gl.getProgramInfoLog(p)); return null; }
    return p;
  };
  const pg = program(GRAIN), ps = program(SNOW);
  if (!pg || !ps) return null;

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const tex = (unit: number, wrap: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const tH = tex(0, gl.CLAMP_TO_EDGE), tG = tex(1, gl.REPEAT);
  const at = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);

  let W = 0, Hh = 0, k = 1, gw = 0, gh = 0, grainAt = 0;
  let pack = new Float32Array(0);

  const makeGrain = (dpr: number) => {
    const n = Math.round(384 * dpr);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tG, 0);
    // not read while it is written
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, n, n);
    gl.useProgram(pg);
    gl.uniform1f(at(pg, 'uN'), n); gl.uniform1f(at(pg, 'uDpr'), dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.bindTexture(gl.TEXTURE_2D, tG);
    grainAt = dpr;
    return n;
  };

  return {
    size(w, h, dpr, cols, rows, cell) {
      canvas.width = W = w; canvas.height = Hh = h;
      gw = cols; gh = rows; k = cell * dpr;
      if (grainAt !== dpr) makeGrain(dpr);
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, null);
      gl.useProgram(ps);
      gl.uniform1i(at(ps, 'uH'), 0); gl.uniform1i(at(ps, 'uG'), 1);
      gl.uniform2f(at(ps, 'uGrid'), gw, gh);
      gl.uniform3f(at(ps, 'uView'), h, dpr, cell);
      gl.uniform1f(at(ps, 'uN'), Math.round(384 * dpr));
      gl.viewport(0, 0, w, h);
      gl.enable(gl.SCISSOR_TEST);
    },
    paint(H, O, M, x0, y0, x1, y1) {
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw - 1, x1); y1 = Math.min(gh - 1, y1);
      if (x0 > x1 || y0 > y1 || gl.isContextLost()) return;
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      if (pack.length < w * h * 4) pack = new Float32Array(w * h * 4);
      for (let y = y0, j = 0; y <= y1; y++) for (let x = x0, i = y * gw + x0; x <= x1; x++, i++, j += 4) { pack[j] = H[i]; pack[j + 1] = O[i]; pack[j + 2] = M[i]; }
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.FLOAT, pack);
      // a cell reaches 3 cells through the smoothing, and as far as its shadow falls, down and to the right
      const X = Math.max(0, Math.floor((x0 - 5) * k)), Y = Math.max(0, Math.floor((y0 - 5) * k));
      const X1 = Math.min(W, Math.ceil((x1 + 10) * k)), Y1 = Math.min(Hh, Math.ceil((y1 + 10) * k));
      if (X1 <= X || Y1 <= Y) return;
      gl.scissor(X, Hh - Y1, X1 - X, Y1 - Y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      gl.deleteTexture(tH); gl.deleteTexture(tG); gl.deleteBuffer(buf); gl.deleteProgram(pg); gl.deleteProgram(ps);
      // free the context itself once the page has let go of the canvas
      setTimeout(() => { if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); }, 0);
    },
  };
}
