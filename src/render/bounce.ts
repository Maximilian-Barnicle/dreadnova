import * as THREE from 'three/webgpu';
import * as TS from 'three/tsl';
import { surface, landAt, snowAt, waterAt, normalAt, ready, X0, Z0 } from '../sim/terrain';
import { patch, PATCH } from '../sim/level';
import { settings, on } from '../options';
const { vec2, vec3, float, int, texture, uniform, positionWorld, normalWorld, mix, max, abs, exp, clamp, dot, smoothstep } = TS as any;

/** Light that bounces, our own small Lumen. The land around him is cut into squares of a few metres. Each one knows its height, its slope, its colour and the trees on it; from that it works out how much sun and sky it gets,
 *  what it gives back, and what it gets from all the others that it can see. What came in last time counts again next time, so the light goes round for as many bounces as one likes. Like Lumen it keeps the light on the surfaces and renews it bit by bit,
 *  unlike Lumen it knows the land and the trees but not every stone. A few rows are renewed in every picture, so the red of a cliff creeps over the grass when the sun turns, lava glows on the rocks, and a gorge is darker than a hilltop.
 *  Every material gets it by itself: it is a light of the scene (BounceNode), and it also shades the light of the sky where little sky is to be seen. */
const AZ = 12, STEPS = [1, 2, 3, 5, 8, 13, 20], DX = Array.from({ length: AZ }, (_, a) => Math.cos(a / AZ * Math.PI * 2)), DZ = Array.from({ length: AZ }, (_, a) => Math.sin(a / AZ * Math.PI * 2)), cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), half = THREE.DataUtils.toHalfFloat;
/** what the ground gives back of the light, by kind of land */
const COLOR: Record<string, number[]> = { sand: [.56, .46, .33], meadow: [.15, .21, .055], forest: [.10, .13, .045], rock: [.25, .24, .22], snow: [.80, .84, .90], rust: [.40, .165, .075], ash: [.070, .062, .060], lava: [.10, .05, .035] };
export class Bounce {
  readonly n: number; readonly cell: number; /** height, slope to x and z, trees 0..1 */ private land: Float32Array; private color: Float32Array; private glow: Float32Array; /** sun on it, what it gives back */ private sunny: Float32Array; private out: Float32Array; private known: Int32Array;
  private data: Uint16Array; tex: THREE.DataArrayTexture; private row = 0; private todo: number[] = []; private ci = 0; private cj = 0; readonly center = uniform(new THREE.Vector2()); readonly power = uniform(settings.bounce); /** full rounds that are done */ rounds = 0; /** milliseconds a picture costs */ cost = 0;
  private odd = false; constructor(private small: boolean) { const n = this.n = small ? 48 : 96; this.cell = small ? 7 : 5; this.land = new Float32Array(n * n * 4); this.color = new Float32Array(n * n * 3); this.glow = new Float32Array(n * n * 3); this.sunny = new Float32Array(n * n); this.out = new Float32Array(n * n * 3); this.known = new Int32Array(n * n).fill(-1); this.data = new Uint16Array(n * n * 4 * 3); for (let i = 0; i < n * n; i++) this.data[i * 4 + 3] = half(1); const t = this.tex = new THREE.DataArrayTexture(this.data, n, n, 3); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; on('bounce', () => { this.power.value = settings.bounce; }); }
  /** the square (i, j) of the world: what it is made of. False when its land has to be worked out first */
  private read(i: number, j: number, now = false) {
    const n = this.n, c = this.cell, o = ((j % n + n) % n) * n + (i % n + n) % n, id = i * 8192 + j; if (this.known[o] === id) return true; const x = X0 + (i + .5) * c, z = Z0 + (j + .5) * c; if (!now && !ready(x, z)) return false; this.known[o] = id;
    const h = surface(x, z), N = normalAt(x, z, c * .5), w = waterAt(x, z), L = landAt(x, z), K = [0, 0, 0]; for (const k in COLOR) { const s = (L as any)[k] as number, q = COLOR[k]; K[0] += q[0] * s; K[1] += q[1] * s; K[2] += q[2] * s; } /* steep ground is bare rock */ const bare = cl((.80 - N[1]) * 5) * (1 - L.rust), lava = L.lava, snow = snowAt(x, z, h, N[1], L); for (let k = 0; k < 3; k++) { K[k] += (COLOR.rock[k] - K[k]) * bare; K[k] += (COLOR.snow[k] - K[k]) * snow; }
    const wet = w > h; if (wet) { const d = cl((w - h) / 6); K[0] = K[0] * (1 - d) * .6 + .012; K[1] = K[1] * (1 - d) * .75 + .035; K[2] = K[2] * (1 - d) * .8 + .05; }
    let tree = 0; const a = Math.floor((x - X0) / PATCH), b = Math.floor((z - Z0) / PATCH); if (a >= 0 && b >= 0 && a < 256 && b < 256) for (const t of patch(a, b).trees) { const d = Math.hypot(t.x - x, t.z - z), r = (t.k === 0 ? 2.4 : 3.6) * t.s; if (d < r + c * .6) tree += cl((r + c * .6 - d) / c) * .7; } tree = cl(tree); K[0] += (.07 - K[0]) * tree * .8; K[1] += (.11 - K[1]) * tree * .8; K[2] += (.03 - K[2]) * tree * .8;
    this.land.set([wet ? w : h, wet ? 0 : -N[0] / N[1], wet ? 0 : -N[2] / N[1], tree], o * 4); this.color.set(K, o * 3); this.glow.set([lava * 5.2, lava * 1.15, lava * .12], o * 3); return true;
  }
  /** sun: where it stands and its colour times its strength; sky: what comes down from an open sky */
  update(x: number, z: number, sun: THREE.Vector3, sunC: THREE.Color, sunI: number, sky: THREE.Color, all = false) {
    if (!settings.bounce) return; const t0 = performance.now(); /* he was carried far away: the new land at once */ if (!all && Math.hypot(x - this.center.value.x, z - this.center.value.y) > this.n * this.cell * .3) { this.whole(x, z, sun, sunC, sunI, sky); return; } const  n = this.n, c = this.cell, N = n >> 1, ci = Math.floor((x - X0) / c), cj = Math.floor((z - Z0) / c); this.ci = ci; this.cj = cj; this.center.value.set(x, z); if (this.small && !all && (this.odd = !this.odd)) return; const rows = all ? n : this.small ? 1 : 3, S = [sunC.r * sunI, sunC.g * sunI, sunC.b * sunI], Y = [sky.r, sky.g, sky.b], flat = Math.hypot(sun.x, sun.z) || 1e-4, sx = sun.x / flat, sz = sun.z / flat, rise = sun.y / flat, land = this.land, end = t0 + (all ? 1e9 : 1.2);
    for (let q = 0; q < rows; q++) {
      const j = cj - N + this.row; let whole = true; for (let a = 0; a < n; a++) if (!this.read(ci - N + a, j, all)) { whole = false; if (performance.now() > end) break; } this.row = (this.row + 1) % n; if (!this.row) this.rounds++; if (!whole) continue;
      for (let a = 0; a < n; a++) {
        const i = ci - N + a, o = ((j % n + n) % n) * n + (i % n + n) % n, h0 = land[o * 4] + 1, ax = land[o * 4 + 1], az = land[o * 4 + 2], tree = land[o * 4 + 3], nl = 1 / Math.hypot(ax, 1, az), look = (u: number, v: number) => { const I = Math.round(i + u), J = Math.round(j + v); return I < ci - N || I >= ci + N || J < cj - N || J >= cj + N ? -1 : ((J % n + n) % n) * n + (I % n + n) % n; };
        /* the sun: is there land in the way? */ let lit = Math.max(0, (sun.y - sun.x * ax - sun.z * az) * nl); if (lit > 0) for (const s of STEPS) { const k = look(sx * s, sz * s); if (k < 0) break; const up = land[k * 4] + land[k * 4 + 3] * 6 - h0, over = (up / (s * c) - rise) * 6; if (over > 0) { lit *= 1 - cl(over); if (lit < .01) break; } } lit *= 1 - tree * .8; this.sunny[o] = lit;
        /* all round: how high does the land stand, and what does it send over? */ let see = 0, bx = 0, bz = 0, r = 0, g = 0, b = 0, sumW = 0; for (let d = 0; d < AZ; d++) { let top = 0; for (const s of STEPS) { const k = look(DX[d] * s, DZ[d] * s); if (k < 0) break; const e = (land[k * 4] + land[k * 4 + 3] * 5 - h0) / (s * c); if (e <= top) continue; /* the strip between the old and the new horizon */ const p0 = top / Math.hypot(1, top), p1 = e / Math.hypot(1, e), w = (Math.asin(p1) - Math.asin(p0)) / 1.5708; top = e; r += this.out[k * 3] * w; g += this.out[k * 3 + 1] * w; b += this.out[k * 3 + 2] * w; bx -= DX[d] * w; bz -= DZ[d] * w; sumW += w; } const v = top * top / (1 + top * top); see += 1 - v; }
        see = see / AZ * (1 - tree * .24); r /= AZ; g /= AZ; b /= AZ; bx = bx / AZ * 2; bz = bz / AZ * 2; /* under trees the light is green */ if (tree) { const k = tree * .46; r += k * .30 * (S[0] * .5 + Y[0]); g += k * .42 * (S[1] * .5 + Y[1]); b += k * .10 * (S[2] * .5 + Y[2]); }
        const C = this.color, G = this.glow, O = this.out, o3 = o * 3; O[o3] = C[o3] * (S[0] * lit + Y[0] * see + r) + G[o3]; O[o3 + 1] = C[o3 + 1] * (S[1] * lit + Y[1] * see + g) + G[o3 + 1]; O[o3 + 2] = C[o3 + 2] * (S[2] * lit + Y[2] * see + b) + G[o3 + 2];
        /* softly from the old to the new, so that one never sees a row jump */ const put = (l: number, v: number[]) => { const at = (l * n * n + o) * 4; for (let k = 0; k < 4; k++) this.data[at + k] = half(v[k]); }; put(0, [r, g, b, see]); put(1, [O[o3], O[o3 + 1], O[o3 + 2], h0 - 1]); put(2, [bx, bz, sumW / AZ, 0]);
      }
    } this.tex.needsUpdate = true; this.cost = this.cost * .97 + (performance.now() - t0) * .03;
  }
  /** everything at once: for the start, after a journey and for tests */ whole(...a: [number, number, THREE.Vector3, THREE.Color, number, THREE.Color]) { for (let k = 0; k < 4; k++) { this.row = 0; this.update(...a, true); } }
  /** what this light is at a point, for tests */ at(x: number, z: number) { const n = this.n, i = Math.floor((x - X0) / this.cell), j = Math.floor((z - Z0) / this.cell), o = ((j % n + n) % n) * n + (i % n + n) % n, f = THREE.DataUtils.fromHalfFloat, d = this.data; return { light: [f(d[o * 4]), f(d[o * 4 + 1]), f(d[o * 4 + 2])], sky: f(d[o * 4 + 3]), sun: this.sunny[o], tree: this.land[o * 4 + 3], height: this.land[o * 4] }; }
}
class BounceLight extends THREE.Light { readonly isBounceLight = true; constructor(readonly grid: Bounce) { super(0xffffff, 1); (this as any).type = 'BounceLight'; } }
/** adds it to every material that takes light */
class BounceNode extends ((THREE as any).AnalyticLightNode as { new(...a: any[]): any }) {
  static get type() { return 'BounceNode'; }
  setup(builder: any) {
    const g: Bounce = this.light.grid, S = g.n * g.cell, uv = positionWorld.xz.sub(vec2(X0, Z0)).div(S), A = texture(g.tex, uv).depth(int(0)).toVar(), B = texture(g.tex, uv).depth(int(1)).toVar(), C = texture(g.tex, uv).depth(int(2)).toVar(), N = normalWorld, off = abs(positionWorld.xz.sub(g.center)), here = smoothstep(S * .48, S * .36, max(off.x, off.y));
    /* high above the ground there is sky all round */ const low = exp(max(positionWorld.y.sub(B.w).sub(3), 0).mul(-.045)).mul(here).mul(g.power.min(1)), side = dot(N.xz, C.xy), open = clamp(A.w.mul(float(1).add(side.mul(.9))), .10, 1), shade = mix(float(1), open, low).toVar();
    const wall = A.xyz.mul(clamp(float(1).sub(side.mul(1.3)).sub(N.y.mul(.25)), 0, 2.2)), floor = B.xyz.mul(clamp(float(.5).sub(N.y.mul(.5)), 0, 1)).mul(.85); builder.context.ambientOcclusion.mulAssign(shade); builder.context.irradiance.addAssign(wall.add(floor).mul(low).mul(g.power).div(max(shade, .2)).max(vec3(0)));
  }
}
(BounceLight as any).registerNode(BounceNode);
/** puts it into the scene; nothing at all when the switch is at zero */
export function buildBounce(scene: THREE.Scene, small: boolean) { if (!settings.bounce) return null; const g = new Bounce(small); scene.add(new BounceLight(g)); return g; }

