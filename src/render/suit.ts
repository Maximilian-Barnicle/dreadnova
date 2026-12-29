import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec3, float, positionGeometry, normalView, mx_noise_float, mx_noise_vec3, smoothstep, time, fract, floor, sin, length, mix, uniform, dot, positionViewDirection, pow, max } = T as any;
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
