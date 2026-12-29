import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec3, float, positionGeometry, Discard, normalView, mx_noise_float, mx_noise_vec3, smoothstep, time, fract, floor, sin, length, mix, uniform, dot, positionViewDirection, pow, max } = T as any;
/** 0 calm … 1 stirred up: rises when the hero does something wild, so the metal ripples */
export const stir = uniform(0);
/** The buddy as a suit: blue liquid metal with tiny pieces of technology drifting inside it. */
export function suitMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }), p = positionGeometry, flow = vec3(0, time.mul(.10), time.mul(.05));
  const n = mx_noise_vec3(p.mul(7).add(flow)).mul(.10).add(mx_noise_vec3(p.mul(21).sub(flow.mul(3))).mul(stir.mul(.22).add(.035)));
  m.normalNode = normalView.add(n).normalize(); m.metalness = 1; m.roughnessNode = mx_noise_float(p.mul(9).add(flow)).mul(.10).add(.27);
  const fres = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 3);
  m.colorNode = Fn(() => { const v = smoothstep(-.35, .45, mx_noise_float(p.mul(5.5).add(flow.mul(1.6)))); return mix(mix(vec3(.020, .085, .30), vec3(.070, .30, .78), v), vec3(.35, .75, 1), fres.mul(.6)); })();
  // drifting bits: small cubes on a jittered grid, seen through the surface
  m.emissiveNode = Fn(() => { const sum = float(0).toVar(); for (const [s, sp] of [[34, .5], [57, .8]]) { const q = p.mul(s).add(vec3(0, time.mul(-sp), 0)), c = floor(q), h = fract(sin(dot(c, vec3(12.99, 78.23, 37.72))).mul(43758.55)), f = fract(q).sub(.5), d = max(f.x.abs(), max(f.y.abs(), f.z.abs())); sum.addAssign(smoothstep(.17, .11, d).mul(smoothstep(.80, .86, h)).mul(sin(time.mul(2.2).add(h.mul(40))).mul(.4).add(.6))); } return vec3(.25, 1.25, 2.2).mul(sum.min(1)).mul(stir.mul(1.6).add(1)); })(); void length;
  return m;
}

/** strength of every light on the suit: grows with levels, and is the only light in the deep sea */
export const suitGlow = uniform(1);
/** 0 face free … 1 helmet closed. The metal flows up from the collar and hardens into plates. */
export const helmet = uniform(0);
const LO = 1.50, HI = 1.90;
/** armour of our own design in dark plasma steel; grow: only as much of it exists as the liquid metal has already formed */
function plate(base: number[], rough: number, grow: boolean, glow = 0) {
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, wear = mx_noise_float(p.mul(vec3(26, 26, 9))).mul(.5).add(mx_noise_float(p.mul(90)).mul(.25));
  m.metalnessNode = float(glow ? 0 : .88); m.roughnessNode = float(rough).add(wear.mul(.16)); const edge = p.y.sub(mix(float(LO), float(HI), helmet)).add(mx_noise_float(p.mul(16).add(time.mul(.8))).mul(.05)), liquid = grow ? smoothstep(-.07, -.005, edge) : float(0);
  m.colorNode = Fn(() => { if (grow) Discard(edge.greaterThan(0)); const c = vec3(...(base as [number, number, number])).mul(wear.mul(.30).add(1)); return mix(c, vec3(.05, .25, .75), liquid); })();
  const pulse = sin(time.mul(1.6).sub(p.y.mul(5))).mul(.12).add(.88); m.emissiveNode = glow ? vec3(.22, .95, 1.6).mul(glow).mul(suitGlow).mul(pulse).mul(stir.mul(.8).add(1)) : vec3(.10, .75, 1.6).mul(liquid).mul(grow ? 1.2 : 0); return m;
}
/** the buddy's own heart, seen through the ring in the chest */
function core() { const m = new THREE.MeshStandardNodeMaterial({ roughness: .1, metalness: .2 }), n = mx_noise_float(positionGeometry.mul(34).add(vec3(0, time.mul(.5), time.mul(.3)))); m.colorNode = vec3(.02, .10, .35); m.emissiveNode = mix(vec3(.03, .22, .9), vec3(.55, 1.7, 2.4), smoothstep(-.25, .45, n)).mul(suitGlow).mul(stir.mul(1.2).add(1)); return m; }
export function suitParts(): Record<string, THREE.Material> {
  const visor = plate([.006, .02, .05], .08, true); visor.metalnessNode = float(.55);
  return { suit: suitMaterial(), armor: plate([.052, .060, .074], .40, false), armor2: plate([.30, .33, .38], .34, false), glow: plate([.1, .5, .7], .4, false, 2.0), core: core(), helm: plate([.052, .060, .074], .38, true), helm2: plate([.30, .33, .38], .34, true), helmglow: plate([.1, .5, .7], .4, true, 2.2), visor };
}
