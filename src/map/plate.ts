import { mapData, waterAt, OX, OZ, SEA } from '../sim/terrain'; import { G, WIDE, soften, type Seen } from './seen';
/** The land of the map, drawn by the graphics chip from the real heights: relief, coast lines, depth of the sea, lines of the same height. What nobody has seen lies under a plain sheet of clay.
 *  It has a small canvas of its own, as sharp as the screen, and works the same with WebGPU and WebGL. Nothing in it moves by itself: a picture is only drawn when somebody moves the map.
 *  Everything that costs much (forest, grain) lies ready in a small picture, so one point of the map is a few looks into pictures and nothing more. */
/** The cover over what nobody has seen: clay, the opposite of the blue and green of the land on the colour wheel (measured in tests/worldmap.mjs, `colour`) */ export const COVER = [.501, .337, .286] as const;
/** points of the smooth edge between seen and not seen */ const V = 512, /** the picture with grain and trees */ NOISE = 256;
const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o;
uniform sampler2D land, kind, high, fog, noise; uniform vec2 mid, size; uniform float span, dot_, count_; const float WIDE = ${WIDE}.; const vec2 O = vec2(${OX}., ${OZ}.); const vec3 COVER = vec3(${COVER.join(', ')});
/* softer than the chip does it by itself: no corners where four points of the picture meet */
vec4 soft(sampler2D t, vec2 uv, float n) { vec2 p = uv * n - .5, i = floor(p), f = p - i, g = 1. - f, a = g * g * g / 6., b = (4. - 3. * f * f * (2. - f)) / 6., c = (4. - 3. * g * g * (2. - g)) / 6., d = f * f * f / 6., u = a + b, v = c + d, q = (i - .5 + b / u) / n, r = (i + 1.5 + d / v) / n; return (texture(t, q) * u.x + texture(t, vec2(r.x, q.y)) * v.x) * u.y + (texture(t, vec2(q.x, r.y)) * u.x + texture(t, r) * v.x) * v.y; }
float line(float h, float every, float w) { float v = h / every, d = max(fwidth(v), 1e-4); return smoothstep(w, w * .3, abs(fract(v - .5) - .5) / d * (1. / dot_)) * smoothstep(.5, .16, d * dot_); }
void main() {
  vec2 s = (gl_FragCoord.xy / size - .5) * vec2(size.x / size.y, -1), p = mid + s * span, uv = (p + O) / WIDE; float px = span / size.y * dot_; /* metres of one point of the page */
    /* the line between seen and not seen, smooth at every size */ float f = soft(fog, uv, 512.).r, inside = step(0., min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y))), away = (f - .5) / max(fwidth(f), 1e-4) / dot_; if (inside < .5) away = -99.;
  vec3 c = vec3(0);
  if (away > -4.) { /* a little under the cover too: at the border of this block the chip cannot tell how fast things change */
    bool close = span < 6000.; vec4 a = close ? soft(land, uv, count_) : texture(land, uv), k = close ? soft(kind, uv, count_) : texture(kind, uv); float h = close ? soft(high, uv, count_).r : texture(high, uv).r, e = a.z * 255. - 128.;
    vec3 t = texture(noise, p / 320.).rgb; float broad = texture(noise, p / 2100.).r, tall = mix(5.2, 9.5, smoothstep(900., 7000., span));
    vec3 n = normalize(vec3((.502 - a.x) * tall, 1, (.502 - a.y) * tall)); float lit = max(dot(n, normalize(vec3(-.55, .62, -.56))), 0.), tone = clamp((h - 40.) / 1500., 0., 1.);
    /* land, darker below and brighter above */ c = mix(vec3(.052, .150, .160), vec3(.50, .66, .76), pow(tone, .72)); c = mix(c, vec3(.060, .200, .165), (1. - smoothstep(.02, .16, tone)) * (.35 + .5 * broad));
    /* woods: close up one sees every crown */ float near = smoothstep(2.4, .6, px), wood = k.r + (broad - .5) * .5, full = smoothstep(.30, .72, wood); c = mix(c, mix(vec3(.022, .125, .105), mix(vec3(.012, .070, .064), vec3(.055, .250, .190), t.g), near), full * .88);
    c = mix(c, vec3(.80, .92, 1), k.g * .85); c = mix(c, vec3(.15, .095, .075), k.a * .75); c = mix(c, vec3(.040, .036, .043), smoothstep(.1, .3, k.b));
    c *= pow(lit, 1.3) * 2.2 + .16; c *= clamp((a.w - .5) * 1.7 + 1., .5, 1.55); c *= .95 + .10 * t.r; c += vec3(1, .26, .04) * smoothstep(.55, .95, k.b) * (.45 + .6 * broad);
    /* lines of the same height */ c += vec3(.16, .38, .46) * (line(h, 50., 1.1) * .30 * smoothstep(8000., 4500., span) + line(h, 250., 1.5) * .5);
    /* water: bright over sand, dark over the deep */ float deep = -e / 128.; vec3 sea = mix(mix(vec3(.060, .320, .390), vec3(.018, .115, .190), smoothstep(.04, .38, deep)), vec3(.006, .030, .062), smoothstep(.34, .98, deep)); sea *= .93 + .14 * broad;
    /* how steep the shore is, over a whole square of the picture, so that its line has the same width everywhere */ vec2 q = vec2(1. / count_, 0); float w = max(fwidth(e) * dot_, .02); if (close && abs(e) < 40.) w = max(length(vec2(texture(land, uv + q).z - texture(land, uv - q).z, texture(land, uv + q.yx).z - texture(land, uv - q.yx).z)) * 255. * px * count_ / (2. * WIDE), .04); float wet = smoothstep(.6, -.6, e / w * dot_); c = mix(c, sea, wet); /* the shore */ c += vec3(.30, .80, .92) * smoothstep(1.9, .5, abs(e) / w) * mix(.75, .38, smoothstep(4000., 10000., span)); c += vec3(.05, .20, .26) * smoothstep(20., 0., abs(e)) * wet * .5;
    /* a net of kilometres */ vec2 g = abs(fract(p / 1000. - .5) - .5) * 1000. / px; c += vec3(.07, .15, .19) * smoothstep(1.0, .2, min(g.x, g.y)) * .4;
    /* the sheet lies above the land and throws a little shade on it */ c *= 1. - .55 * exp(-max(away, 0.) / 7.); c = pow(clamp(c, 0., 1.), vec3(1. / 2.25));
  }
  if (away < 1.) {
    /* the cover: thin slanting lines, always about as far apart on the screen, whatever one looks at; between two sizes one melts into the other */
    float q = (p.x + p.y) * .7071 / px / 15., l = log2(px), every = exp2(floor(l)) * 10.6, m = fract(l), v = (p.x + p.y) / every, d = every / px; float one = smoothstep(1.3, .3, abs(fract(v) - .5) * d), two = smoothstep(1.3, .3, abs(fract(v * .5 + .25) - .5) * d * 2.); q = mix(one, two, smoothstep(.35, .95, m));
    vec3 u = COVER * (.95 + .10 * texture(noise, p / px / 2600.).r) + (q - .12) * .024; { vec2 b = min(p + O, WIDE - p - O) / px; float edge = min(b.x, b.y); u *= 1. - .05 * step(edge, 0.); /* the end of the world: a fine double line */ u += .11 * (smoothstep(1.4, .5, abs(edge)) + smoothstep(1.2, .4, abs(edge + 5.)) * .6); } u += vec3(.30, .27, .24) * smoothstep(2.6, .7, abs(away + 1.4)) * inside; c = mix(u, c, smoothstep(-.5, .5, away));
  }
  o = vec4(c, 1);
}`;
export class Plate {
  readonly canvas = document.createElement('canvas'); /** middle in metres */ x = 0; z = 0; /** metres from the upper to the lower edge */ span = 3000; /** pictures drawn so far; for tests */ count = 0; /** it cannot draw at all here */ missing = false;
  private g: WebGL2RenderingContext | null = null; private u: Record<string, WebGLUniformLocation | null> = {}; private made: Promise<void> | null = null; private fine = false; private A!: Uint8Array; private B!: Uint8Array; private H!: Uint16Array; private n = 0; private N!: Uint8Array; private fog: WebGLTexture | null = null; private edge = new Uint16Array(V * V); private stale = true; /** milliseconds it may work at a stretch: few while he plays, more once somebody waits for it */ slice = 2; /** points of the canvas for one point of the page */ private dot = 1;
  constructor(private small: boolean) { this.canvas.className = 'land'; this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.g = null; this.canvas.hidden = true; }); this.canvas.addEventListener('webglcontextrestored', () => { this.start(); this.stale = true; this.canvas.hidden = !this.g; this.again(); }); }
  /** the picture has to be drawn again although nobody moved */ again = () => {};
  /** everything about the land in pictures: slope to the east and to the south, depth of the water or height, light in the hollows; how much forest, snow, fire and sand. In slices, so nothing stands still */
  async make() {
    if (this.made) return this.made; let done = () => {}; this.made = new Promise<void>(r => { done = r; }); const { n: N, h: H, t: K } = mapData(), q = this.small ? 2 : 1, n = this.n = Math.floor(N / q), px = WIDE / n, A = this.A = new Uint8Array(n * n * 4), B = this.B = new Uint8Array(n * n * 4), hgt = this.H = new Uint16Array(n * n), at = (i: number, j: number) => H[Math.min(N - 1, Math.max(0, j * q)) * N + Math.min(N - 1, Math.max(0, i * q))], byte = (v: number) => Math.max(0, Math.min(255, Math.round(v))); let t = performance.now(); const pause = async () => { if (performance.now() - t > this.slice) { await new Promise(r => setTimeout(r, this.slice < 5 ? 12 : 0)); t = performance.now(); } };
    /* the height of the water in three rows, one above and one below */ const row = (j: number, W: Float32Array) => { for (let i = 0; i < n; i++) W[i + 1] = waterAt(-OX + (i + .5) * px, -OZ + (Math.min(n - 1, Math.max(0, j)) + .5) * px); W[0] = W[1]; W[n + 1] = W[n]; return W; }; let W0 = row(-1, new Float32Array(n + 2)), W1 = row(0, new Float32Array(n + 2)), W2 = row(1, new Float32Array(n + 2));
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) { const k = j * n + i, o = k * 4, h = at(i, j), w = W1[i + 1], l = Math.max(at(i - 1, j), w), r = Math.max(at(i + 1, j), w), u = Math.max(at(i, j - 1), w), d = Math.max(at(i, j + 1), w), big = (at(i - 5, j) + at(i + 5, j) + at(i, j - 5) + at(i, j + 5)) / 4;
        A[o] = byte(128 + (r - l) / (2 * px) * 90); A[o + 1] = byte(128 + (d - u) / (2 * px) * 90); /* 128 = the shore: above it land in steps of a quarter of a metre, below it depth */ /* and next to a lake its level counts, so that the shore becomes a smooth line */ const wet = (a: number, b: number, v: number) => v > w && at(i + a, j + b) < v ? v : -1e4, near = h < w ? w : Math.max(w, wet(-1, -1, W0[i]), wet(0, -1, W0[i + 1]), wet(1, -1, W0[i + 2]), wet(-1, 0, W1[i]), wet(1, 0, W1[i + 2]), wet(-1, 1, W2[i]), wet(0, 1, W2[i + 1]), wet(1, 1, W2[i + 2])), e = h - (near > w && h > near ? near : w); A[o + 2] = byte(e >= 0 ? 128 + Math.min(127, Math.sqrt(e) * 9 + 3) : 128 - Math.min(128, Math.sqrt(-e) * 10 + 3)); A[o + 3] = byte(128 + (h - big) * 2.2);
        hgt[k] = half(h - SEA); const g = K[Math.min(N - 1, j * q) * N + Math.min(N - 1, i * q)]; B[o] = g === 6 ? 255 : g === 5 ? 90 : 0; B[o + 1] = g === 8 ? 255 : 0; B[o + 2] = g === 11 ? 255 : g === 10 ? 70 : 0; B[o + 3] = g === 9 ? 255 : 0; }
      const W = W0; W0 = W1; W1 = W2; W2 = row(j + 2, W); await pause();
    }
    this.N = new Uint8Array(NOISE * NOISE * 4); for (let j = 0; j < NOISE; j++) { grain(this.N, j); await pause(); } this.start(); this.fine = true; done(); this.again();
  }
  /** does one see this place on the map, or does the cover lie over it? */ shown(x: number, z: number) { const i = Math.floor((x + OX) / WIDE * V), j = Math.floor((z + OZ) / WIDE * V); return i >= 0 && j >= 0 && i < V && j < V && this.edge[j * V + i] >= HALF; }
  get ready() { return this.fine; }
  /** hands the pictures to the graphics chip, also again after it lost them */
  private start() {
    const g = this.g ?? this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', desynchronized: false }); if (!g) { console.warn('no map: WebGL2 is missing'); this.missing = this.canvas.hidden = true; return; } this.g = g;
    const P = g.createProgram()!, part = (t: number, s: string) => { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); g.attachShader(P, x); return x; }, a = part(g.VERTEX_SHADER, VERT), b = part(g.FRAGMENT_SHADER, FRAG); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS) && !g.isContextLost()) { console.error('map', g.getShaderInfoLog(a), g.getShaderInfoLog(b), g.getProgramInfoLog(P)); this.g = null; this.missing = this.canvas.hidden = true; return; } g.useProgram(P); g.bindVertexArray(g.createVertexArray());
    const pic = (unit: number, name: string, n: number, inner: number, f: number, ty: number, d: ArrayBufferView, mip: boolean, wrap: number = g.CLAMP_TO_EDGE) => { const x = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, x); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, inner, n, n, 0, f, ty, d); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap); if (mip) g.generateMipmap(g.TEXTURE_2D); g.uniform1i(g.getUniformLocation(P, name), unit); return x; };
    pic(0, 'land', this.n, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, this.A, true); pic(1, 'kind', this.n, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, this.B, true); pic(2, 'high', this.n, g.R16F, g.RED, g.HALF_FLOAT, this.H, false); this.fog = pic(3, 'fog', V, g.R16F, g.RED, g.HALF_FLOAT, this.edge, false); pic(4, 'noise', NOISE, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, this.N, true, g.REPEAT); for (const k of ['mid', 'size', 'span', 'dot_']) this.u[k] = g.getUniformLocation(P, k); g.uniform1f(g.getUniformLocation(P, 'count_'), this.n); g.disable(g.DITHER);
  }
  /** takes over what has been discovered since; true = there was something new */
  update(seen: Seen) { if (!this.fine || !seen.changed && !this.stale) return false; seen.changed = this.stale = false; { const a = soften(seen.bits, 0, 0, G, V / G); for (let k = 0; k < V * V; k++) this.edge[k] = half(a[k]); }; const g = this.g; if (g) { g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, this.fog); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, V, V, g.RED, g.HALF_FLOAT, this.edge); } return true; }
  /** as sharp as the screen, but never more than a phone can fill easily */
  fit(w: number, h: number) { const d = this.dot = Math.min(devicePixelRatio || 1, this.small ? 2 : 2.5, Math.sqrt((this.small ? 2.2e6 : 6e6) / (w * h))), W = Math.round(w * d), H = Math.round(h * d); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } }
  draw() { const g = this.g; this.count++; if (!g || !this.fine) return; const { width: w, height: h } = this.canvas; g.viewport(0, 0, w, h); g.uniform2f(this.u.mid, this.x, this.z); g.uniform2f(this.u.size, w, h); g.uniform1f(this.u.span, this.span); g.uniform1f(this.u.dot_, this.dot); g.drawArrays(g.TRIANGLES, 0, 3); }
}
const F = new Float32Array(1), I = new Uint32Array(F.buffer), HALF = half(.5);
/** a number with half of the bits */ function half(v: number) { F[0] = v; const x = I[0], s = x >> 16 & 0x8000, e = (x >> 23 & 255) - 112; return e <= 0 ? s : e > 30 ? s | 0x7bff : s | e << 10 | x >> 13 & 1023; }
/** one row of a picture that fits to itself on all sides: grain in red, crowns of trees in green */
function grain(D: Uint8Array, j: number) {
  const r = (x: number, y: number, k: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }, N = NOISE, ss = (t: number) => t * t * (3 - 2 * t);
  for (let i = 0; i < N; i++) {
    let v = 0, w = 0; for (let c = 8, a = 1, k = 0; c <= 64; c *= 2, a *= .55, k++) { const x = i / N * c, y = j / N * c, X = Math.floor(x), Y = Math.floor(y), u = ss(x - X), q = ss(y - Y), at = (p: number, s: number) => r((X + p) % c, (Y + s) % c, k); v += a * ((at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - q) + (at(0, 1) * (1 - u) + at(1, 1) * u) * q); w += a; }
    /* 26 crowns on each side, each in a place of its own */ const C = 26, x = i / N * C, y = j / N * C, X = Math.floor(x), Y = Math.floor(y); let d = 9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = (X + a + C) % C, s = (Y + b + C) % C; d = Math.min(d, Math.hypot(X + a + .15 + .7 * r(p, s, 91) - x, Y + b + .15 + .7 * r(p, s, 92) - y) / (.75 + .5 * r(p, s, 93))); }
    const o = (j * N + i) * 4; D[o] = Math.max(0, Math.min(255, ((v / w - .5) * 1.7 + .5) * 255)); D[o + 1] = Math.max(0, Math.min(1, (.62 - d) / .5)) * 255; D[o + 3] = 255;
  }
}
