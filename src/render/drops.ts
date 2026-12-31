import * as THREE from 'three/webgpu';
import { Fn, attribute, positionLocal, uniform, vec2, vec3, vec4, float, cameraViewMatrix, cameraProjectionMatrix, varying, length, smoothstep, step, max, min } from './tsl'; import { pale } from './sun';

const dyn = (n: number, k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k).fill(k === 4 ? -1e4 : 0), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
type P3 = { x: number; y: number; z: number };
/** Single drops of water, or crumbs of earth (`grit`, each with its own colour). Each one is thrown once and then flies on the graphics chip: a bright streak along its own path that ends where it meets the water or the ground again. */
export class Drops {
  mesh: THREE.Mesh; now = uniform(0); tint = uniform(new THREE.Vector3(1, 1, 1)); private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private e: THREE.InstancedBufferAttribute | null = null; private k = 0; private last = -1e4; private fresh = false;
  constructor(scene: THREE.Scene, public n: number, grit = false) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('da', this.a = dyn(n, 4)); g.setAttribute('db', this.b = dyn(n, 4)); g.setAttribute('dc', this.c = dyn(n, 2)); if (grit) g.setAttribute('dk', this.e = dyn(n, 3)); g.instanceCount = n; const id = grit ? 'G' : '';
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), q = varying(vec2(0), 'vDropQ' + id) as any, al = varying(float(0), 'vDropA' + id) as any, col = grit ? varying(attribute('dk', 'vec3'), 'vDropC') : null;
    m.vertexNode = Fn(() => {
      const a = attribute('da', 'vec4'), b = attribute('db', 'vec4'), c = attribute('dc', 'vec2'), t = this.now.sub(a.w).toVar(), p = a.xyz.add(b.xyz.mul(t)).sub(vec3(0, t.mul(t).mul(5.4), 0)).toVar(), on = step(0, t).mul(step(t, c.y)).mul(step(c.x, p.y)).toVar();
      const P = cameraViewMatrix.mul(vec4(p, 1)).toVar(), D = cameraViewMatrix.mul(vec4(b.xyz.sub(vec3(0, t.mul(10.8), 0)), 0)).xy.toVar(), sp = length(D).toVar(), dir = D.div(max(sp, .001)).toVar(), w = min(max(b.w, P.z.negate().mul(.0012)), P.z.negate().mul(.0052)).toVar(); /* never thinner than half a pixel, never a white grain before the lens */
      q.assign(positionLocal.xy); al.assign(min(1, b.w.div(w).mul(grit ? 1.6 : 1.25)).mul(smoothstep(c.y.mul(.6), c.y, t).oneMinus()).mul(smoothstep(.5, 3.2, P.z.negate())));
      return cameraProjectionMatrix.mul(vec4(P.xy.add(dir.mul(positionLocal.y.mul(w.add(sp.mul(grit ? .006 : .017))))).add(vec2(dir.y, dir.x.negate()).mul(positionLocal.x.mul(w))), P.z, 1)).mul(on);
    })();
    m.colorNode = Fn(() => { const d = length(q), e = smoothstep(grit ? .6 : .3, 1, d).oneMinus(); if (col) /* lit from above, dark below */ return vec4(col.mul(q.y.mul(.25).add(.95)).mul(this.tint).mul(pale), e.mul(al)); return vec4(vec3(.74, .87, .95).add(vec3(.28, .2, .14).mul(smoothstep(0, .55, d).oneMinus())).mul(this.tint).mul(pale), e.mul(al).mul(.74)); })();
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  /** a drop at p that starts with speed v, s metres thick; it is gone below the height `floor` */
  add(p: P3, v: P3, s = .05, life = 1.6, floor = -1e4, colour?: number[]) { const i = this.k; this.k = (this.k + 1) % this.n; this.a.setXYZW(i, p.x, p.y, p.z, this.now.value); this.b.setXYZW(i, v.x, v.y, v.z, s); this.c.setXY(i, floor, life); if (this.e && colour) this.e.setXYZ(i, colour[0], colour[1], colour[2]); this.last = Math.max(this.last, this.now.value + life); this.fresh = true; }
  update(dt: number, tint: number[]) { this.now.value += dt; this.tint.value.set(tint[0], tint[1], tint[2]); this.mesh.visible = this.now.value < this.last; if (this.fresh) { this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; if (this.e) this.e.needsUpdate = true; this.fresh = false; } }
}
