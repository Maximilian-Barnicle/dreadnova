import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, texture, mix, smoothstep, max, pow, dot, time, reflect, uv, sin, fract, attribute, varying, abs, clamp, exp, uniformArray, Loop, length } from './tsl';
import { grid, CELLS, SIZE, WATER, surface } from '../sim/terrain';
import { skyColor, SUN } from './sky';
import type { Tex } from './ground';

/** rings on the water: x, z, start time, strength */
export const rings = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)));
let ri = 0; export function ring(x: number, z: number, now: number, s: number) { rings.array[ri++ % 6].set(x, z, now, s); }
export const now = { value: 0 };

export function buildWater(scene: THREE.Scene, t: Tex, clock: any) {
  const n = CELLS + 1, g = grid(), d = new Uint16Array(n * n * 4), h = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n * n; i++) { d[i * 4] = h(g[i]); d[i * 4 + 3] = h(1); }
  const bed = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); bed.minFilter = bed.magFilter = THREE.LinearFilter; bed.needsUpdate = true;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  m.colorNode = Fn(() => {
    const p = positionWorld.xz, W = (s: number, vx: number, vz: number) => texture(t.pebble_n, p.mul(s).add(vec2(time.mul(vx), time.mul(vz)))).xy.sub(.5);
    const w = W(.031, .009, .006).add(W(.083, -.012, .011)).add(W(.21, .018, -.02).mul(.7)).toVar();
    const falls = smoothstep(26, 3, length(p.sub(vec2(-84, -24))));
    Loop(6, ({ i }: any) => { const r = rings.element(i), age = clock.sub(r.z), q = p.sub(r.xy), l = max(length(q), .01), k = l.sub(age.mul(2.6)), a = exp(k.mul(k).mul(-5)).mul(exp(age.mul(-1.1))).mul(r.w).mul(smoothstep(0, .05, age)); w.addAssign(q.div(l).mul(sin(k.mul(9))).mul(a)); });
    const v = cameraPosition.sub(positionWorld).normalize(), depth = max(float(WATER).sub(texture(bed, p.add(SIZE / 2).div(SIZE / CELLS).add(.5).div(n)).r), 0).toVar();
    const nn = vec3(w.x.mul(.19), 1, w.y.mul(.19)).normalize(), r = reflect(v.negate(), nn), f = pow(float(1).sub(max(dot(v, nn), 0)), 4).mul(.9).add(.04);
    const deep = mix(vec3(.16, .52, .50), vec3(.012, .115, .20), smoothstep(.2, 6.5, depth)), sky = skyColor(vec3(r.x, max(r.y, .02), r.z).normalize());
    const spark = pow(max(dot(r, vec3(SUN.x, SUN.y, SUN.z)), 0), 420).mul(14);
    const foamN = texture(t.rock_c, p.mul(.16).add(w.mul(.12)).add(time.mul(.006))).g, foam = smoothstep(.42, .62, foamN.add(smoothstep(.55, .0, depth).mul(.42)).add(falls.mul(.36)).sub(.04)).mul(max(smoothstep(.75, .1, depth), falls));
    const c = mix(deep, sky, f).add(vec3(1, .9, .7).mul(spark)).toVar(); c.assign(mix(c, vec3(.88, .94, .96), foam.mul(.85)));
    return vec4(c, max(max(smoothstep(.0, .9, depth).mul(.55).add(smoothstep(1, 5, depth).mul(.42)), f), foam.mul(.9)).mul(smoothstep(0, .06, depth)));
  })();
  const me = new THREE.Mesh(new THREE.PlaneGeometry(SIZE - 10, SIZE - 10, 1, 1).rotateX(-Math.PI / 2), m); me.position.y = WATER; me.renderOrder = 2; scene.add(me);

  // waterfall: a stream over the plateau that turns into a free fall
  const X = -84, path: [number, number, number][] = []; let z = -72; while (z < 0 && surface(X, z + 1.2) > surface(X, -60) - 7) { path.push([surface(X, z) + .35, z, 0]); z += 1.2; }
  const y0 = surface(X, z) + .3, z0 = z; let vz = 5.2; for (let k = 0; ; k++) { const T = k * .085, y = y0 - 11 * T * T; path.push([Math.max(y, WATER - .3), z0 + vz * T, 1]); if (y < WATER) break; }
  const layers: THREE.BufferGeometry[] = []; for (const [dz, wid, seed] of [[0, 5.2, 0], [.55, 4.2, .37], [1.05, 2.8, .71]]) {
    const P: number[] = [], U: number[] = [], F: number[] = [], I: number[] = [], S = 8; let len = 0;
    path.forEach(([y, zz, fall], k) => { if (k) len += Math.hypot(y - path[k - 1][0], zz - path[k - 1][1]); const spread = 1 + fall * .035 * Math.max(0, y0 - y) * .6; for (let s = 0; s <= S; s++) { const u = s / S - .5; P.push(X + u * wid * spread + Math.sin(k * .5 + seed * 9) * .12, y - Math.abs(u) * .3 * (1 - fall), zz + dz * fall * Math.min(1, (y0 - y) * .25) - u * u * 1.1 * fall); U.push(s / S + seed, len); F.push(fall * Math.min(1, (y0 - y) / 6), s / S); } });
    for (let k = 0; k < path.length - 1; k++) for (let s = 0; s < S; s++) { const o = k * (S + 1) + s; I.push(o, o + S + 1, o + 1, o + 1, o + S + 1, o + S + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('fall', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); layers.push(g);
  }
  const fm = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  fm.colorNode = Fn(() => { const f = varying(attribute('fall', 'vec2')) as any, sp = mix(.35, 1.05, f.x), a = texture(t.rock_c, vec2(uv().x.mul(1.4), uv().y.mul(.045).sub(time.mul(sp).mul(.55)))).g, b = texture(t.rock_c, vec2(uv().x.mul(3.1), uv().y.mul(.09).sub(time.mul(sp).mul(.95)))).g, s = smoothstep(.28, .85, a.mul(.75).add(b.mul(.75))), e = smoothstep(0, .16, f.y).mul(smoothstep(1, .84, f.y)); return vec4(mix(vec3(.30, .60, .66), vec3(.93, .97, 1.0), s.mul(.75).add(f.x.mul(.3))), e.mul(clamp(s.mul(.95).add(f.x.mul(.15)).add(.12), 0, 1))); })();
  for (const g of layers) { const w = new THREE.Mesh(g, fm); w.renderOrder = 3; scene.add(w); }
  const end = path[path.length - 1];
  return { foot: new THREE.Vector3(X, WATER, end[1]), lip: new THREE.Vector3(X, y0, z0) };
}
void fract; void abs;
