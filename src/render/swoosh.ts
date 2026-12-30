import * as THREE from 'three/webgpu';
import { Fn, attribute, smoothstep, uniform, varying, vec3, vec4 } from './tsl';
/** What a fast foot leaves in the air: a ribbon between two points over the last moments. Plasma from the suit, no more than a breath of air without it. */
const MOMENTS = 11, PARTS = 5, LIFE = .15, n = (MOMENTS - 1) * PARTS + 1;
interface Moment { a: THREE.Vector3; b: THREE.Vector3; t: number; k: number }
export class Swoosh {
  mesh: THREE.Mesh; private pos: THREE.BufferAttribute; private heat: THREE.BufferAttribute; private list: Moment[] = []; private free: Moment[] = []; private tint = uniform(new THREE.Color(1, 1, 1)); private glow = uniform(1);
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I);
    g.setAttribute('position', this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); g.setAttribute('heat', this.heat = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), h = varying(attribute('heat', 'vec2'), 'vHeat');
    // soft over its width, with one bright line where the toes were
    m.colorNode = Fn(() => { const k = h.y, w = k.mul(k).mul(.75).add(smoothstep(.80, .97, k).mul(this.glow)); return vec4(vec3(this.tint as any).mul(w).mul(h.x), 1); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  /** a: the hot edge, b: the soft one; k 0..1 how strong it is now */
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, k: number, c: number[], hot = 1) {
    const L = this.list; for (const x of L) x.t += dt; while (L.length && (L[0].t > LIFE || L.length >= MOMENTS)) this.free.push(L.shift()!);
    if (k > .01 || L.length && L[L.length - 1].k > .01) { const x = this.free.pop() ?? { a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, k: 0 }; x.a.copy(a); x.b.copy(b); x.t = 0; x.k = k; L.push(x); } else if (L.length && L[L.length - 1].t > LIFE) { this.free.push(...L); L.length = 0; }
    const m = L.length; this.mesh.visible = m > 1 && dt > 0 || m > 1 && this.mesh.visible; if (m < 2) return; (this.tint.value as THREE.Color).setRGB(c[0], c[1], c[2]); this.glow.value = hot;
    // a smooth curve through the moments: in one picture the foot covers half a metre
    const P = this.pos.array as Float32Array, H = this.heat.array as Float32Array; let o = 0, last = 0;
    for (let i = 0; i < m - 1; i++) { const p0 = L[Math.max(0, i - 1)], p1 = L[i], p2 = L[i + 1], p3 = L[Math.min(m - 1, i + 2)];
      for (let j = i ? 1 : 0; j <= PARTS; j++) { const u = j / PARTS, u2 = u * u, u3 = u2 * u, w0 = -.5 * u3 + u2 - .5 * u, w1 = 1.5 * u3 - 2.5 * u2 + 1, w2 = -1.5 * u3 + 2 * u2 + .5 * u, w3 = .5 * u3 - .5 * u2, at = o * 6;
        for (const [e, q] of [['a', 0], ['b', 3]] as const) { P[at + q] = p0[e].x * w0 + p1[e].x * w1 + p2[e].x * w2 + p3[e].x * w3; P[at + q + 1] = p0[e].y * w0 + p1[e].y * w1 + p2[e].y * w2 + p3[e].y * w3; P[at + q + 2] = p0[e].z * w0 + p1[e].z * w1 + p2[e].z * w2 + p3[e].z * w3; }
        const f = Math.max(0, 1 - (p1.t + (p2.t - p1.t) * u) / LIFE), h = (p1.k + (p2.k - p1.k) * u) * f * Math.sqrt(f); H[o * 4] = H[o * 4 + 2] = h; H[o * 4 + 1] = 1; H[o * 4 + 3] = 0; last = o++; } }
    this.mesh.geometry.setDrawRange(0, last * 6); this.pos.needsUpdate = this.heat.needsUpdate = true;
  }
}
