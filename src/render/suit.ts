import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { attribute, varying, Fn, vec3, float, positionGeometry, Discard, normalView, mx_noise_float, mx_noise_vec3, smoothstep, time, fract, floor, sin, length, mix, uniform, dot, positionViewDirection, pow, max } = T as any;
/** 0 calm … 1 stirred up: rises when the hero does something wild, so the metal ripples */
export const stir = uniform(0);
/** 0 plain clothes … 1 the whole suit: the metal spreads from the chest over the body */
export const worn = uniform(1);
const spread = (T as any).Fn(() => length(positionGeometry.sub(vec3(0, 1.30, .02))).add(mx_noise_float(positionGeometry.mul(9)).mul(.07)).sub(worn.mul(1.75)));      // below 0: metal is here
/** The buddy as a suit: blue liquid metal with tiny pieces of technology drifting inside it. */
export function suitMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }), p = positionGeometry, flow = vec3(0, time.mul(.10), time.mul(.05));
  const n = mx_noise_vec3(p.mul(7).add(flow)).mul(.10).add(mx_noise_vec3(p.mul(21).sub(flow.mul(3))).mul(stir.mul(.22).add(.035)));
  // dark woven armour skin; the liquid metal runs through it in wide veins that slowly change their way
  const w1 = mx_noise_float(p.mul(5.2).add(flow.mul(1.4))), w2 = mx_noise_float(p.mul(11.5).sub(flow.mul(2)).add(3.7)), vein = smoothstep(.13, .035, w1.abs().add(w2.mul(.05))).add(smoothstep(.16, .42, w2.mul(.7).add(w1.mul(.6)))).min(1);
  const hx = (q: any) => { const r = vec3(q.x.add(q.z), q.y, 0), a = fract(r.x).sub(.5).abs(), b = fract(r.y.add(floor(r.x).mul(.5))).sub(.5).abs(); return max(a, b); }, weave0 = hx(p.mul(150)), rib = smoothstep(.36, .5, weave0);
  m.normalNode = normalView.add(n.mul(vein)).normalize(); m.metalness = 1; m.roughnessNode = mix(rib.mul(.22).add(.50), mx_noise_float(p.mul(9).add(flow)).mul(.10).add(.20), vein);
  const fres = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 3);
  m.colorNode = Fn(() => { const v = smoothstep(-.35, .45, w1); const liquid = mix(mix(vec3(.020, .10, .40), vec3(.080, .36, .92), v), vec3(.35, .75, 1), fres.mul(.6)), skin = mix(vec3(.030, .040, .058), vec3(.010, .013, .020), rib).add(vec3(.02, .05, .10).mul(fres)); return mix(skin, liquid, vein); })();
  // drifting bits: small cubes on a jittered grid, seen through the surface
  const bits = Fn(() => { const sum = float(0).toVar(); for (const [s, sp] of [[34, .5], [57, .8]]) { const q = p.mul(s).add(vec3(0, time.mul(-sp), 0)), c = floor(q), h = fract(sin(dot(c, vec3(12.99, 78.23, 37.72))).mul(43758.55)), f = fract(q).sub(.5), d = max(f.x.abs(), max(f.y.abs(), f.z.abs())); sum.addAssign(smoothstep(.17, .11, d).mul(smoothstep(.80, .86, h)).mul(sin(time.mul(2.2).add(h.mul(40))).mul(.4).add(.6))); } return vec3(.25, 1.25, 2.2).mul(sum.min(1)).mul(stir.mul(1.6).add(1)); })(); m.emissiveNode = (bits as any).mul(vein).add(vec3(.01, .06, .16).mul(vein)); void length;
  // under it: the walking clothes of somebody who only wanted to go hiking
  const edge = spread().toVar(), metal = smoothstep(.01, -.02, edge), rim = smoothstep(.10, .0, edge).mul(smoothstep(-.10, .0, edge)).mul(smoothstep(.001, .03, worn));
  const x = positionGeometry.x.abs(), y = positionGeometry.y, weave = sin(p.x.add(p.z).mul(900)).mul(sin(p.y.mul(900))).mul(.10).add(mx_noise_float(p.mul(30)).mul(.18)).add(1);
  const jacket = vec3(.17, .20, .15), trousers = vec3(.115, .10, .085), boots = vec3(.055, .032, .020), face = vec3(.35, .19, .125), cloth = mix(mix(mix(boots, trousers, smoothstep(.25, .27, y)), vec3(.03, .02, .015), smoothstep(.955, .965, y).mul(smoothstep(1.005, .995, y))), jacket, smoothstep(1.0, 1.005, y)).mul(weave), clothes = mix(cloth, face, smoothstep(.70, .71, x));
  m.colorNode = mix(clothes, m.colorNode as any, metal); m.metalnessNode = metal; m.roughnessNode = mix(float(.92), m.roughnessNode as any, metal); m.emissiveNode = mix(vec3(0), m.emissiveNode as any, metal).add(vec3(.2, 1.3, 2.6).mul(rim)); m.normalNode = mix(normalView, m.normalNode as any, metal).normalize();
  return m;
}

/** strength of every light on the suit: grows with levels, and is the only light in the deep sea */
export const suitGlow = uniform(1);
/** 0 face free … 1 helmet closed. The metal flows up from the collar and hardens into plates. */
export const helmet = uniform(0);
const LO = 1.50, HI = 1.90;
/** every piece of armour: colour, roughness, metal, how much it glows, 1 = part of the helmet */
export const PLATES: Record<string, number[]> = { armor: [.052, .060, .074, .40, .88, 0, 0], armor2: [.30, .33, .38, .34, .88, 0, 0], glow: [.1, .5, .7, .4, 0, 2.0, 0], helm: [.052, .060, .074, .38, .88, 0, 1], helm2: [.30, .33, .38, .34, .88, 0, 1], helmglow: [.1, .5, .7, .4, 0, 2.2, 1], visor: [.006, .02, .05, .08, .55, 0, 1] };
/** armour of our own design in dark plasma steel. Of the helmet only as much exists as the liquid metal has already formed */
function plates() {
  const P = varying(attribute('plate', 'vec4'), 'vPlate') as any, K = varying(attribute('kind', 'vec3'), 'vKind') as any, cap = K.z, glow = K.y;
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, wear = mx_noise_float(p.mul(vec3(26, 26, 9))).mul(.5).add(mx_noise_float(p.mul(90)).mul(.25));
  m.metalnessNode = K.x; m.roughnessNode = P.w.add(wear.mul(.16)); const edge = p.y.sub(mix(float(LO), float(HI), helmet)).add(mx_noise_float(p.mul(16).add(time.mul(.8))).mul(.05)), liquid = smoothstep(-.07, -.005, edge).mul(cap);
  m.colorNode = Fn(() => { Discard(spread().greaterThan(-.06)); Discard(edge.greaterThan(0).and(cap.greaterThan(.5))); return mix(P.xyz.mul(wear.mul(.30).add(1)), vec3(.05, .25, .75), liquid); })();
  const pulse = sin(time.mul(1.6).sub(p.y.mul(5))).mul(.12).add(.88); m.emissiveNode = mix(vec3(.10, .75, 1.6).mul(liquid).mul(1.2), vec3(.22, .95, 1.6).mul(glow).mul(suitGlow).mul(pulse).mul(stir.mul(.8).add(1)), glow.greaterThan(.01).select(1, 0)); return m;
}
/** the buddy's own heart, seen through the ring in the chest */
function core() { const m = new THREE.MeshStandardNodeMaterial({ roughness: .1, metalness: .2 }), n = mx_noise_float(positionGeometry.mul(34).add(vec3(0, time.mul(.5), time.mul(.3)))); m.colorNode = Fn(() => { Discard(spread().greaterThan(-.06)); return vec3(.02, .10, .35); })(); m.emissiveNode = mix(vec3(.03, .22, .9), vec3(.55, 1.7, 2.4), smoothstep(-.25, .45, n)).mul(suitGlow).mul(stir.mul(1.2).add(1)); return m; }
export function suitParts(): Record<string, THREE.Material> { return { suit: suitMaterial(), plates: plates(), core: core() }; }
