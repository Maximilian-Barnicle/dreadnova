import * as THREE from 'three/webgpu';
import { settings } from '../settings';
/** How heavy things feel: camera shake that grows with the square of the impact, short freezes on hits, slow motion on big moments. */
export class Weight {
  /** controllers and phones shake with it */ felt: ((k: number) => void) | null = null; trauma = 0; private t = 0; private stopT = 0; private slowT = 0; private slowK = 1; private dir = new THREE.Vector3(); private punch = 0; private E = new THREE.Euler(); private Q = new THREE.Quaternion(); private o = new THREE.Vector3();
  private n(i: number, f: number) { const x = this.t * f + i * 37.7, a = Math.floor(x), k = x - a, s = k * k * (3 - 2 * k), h = (v: number) => { const q = Math.sin(v * 127.1 + i * 311.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; }; return h(a) * (1 - s) + h(a + 1) * s; }
  /** k from 0 to 1; many small hits add up slowly */
  add(k: number, from?: { x: number; y: number; z: number }, cam?: THREE.Vector3) { this.felt?.(k); this.trauma = Math.min(1, Math.max(this.trauma, k) + Math.min(this.trauma, k) * .25); if (from && cam && k > .25) { this.dir.set(cam.x - from.x, 0, cam.z - from.z).normalize(); this.punch = Math.max(this.punch, k); } }
  /** freeze for some milliseconds */ stop(ms: number) { this.stopT = Math.max(this.stopT, ms / 1000); }
  slow(k: number, sec: number) { this.slowK = k; this.slowT = sec; }
  /** real seconds in, game seconds out */
  tick(dt: number) { if (this.stopT > 0) { this.stopT -= dt; return dt * .04; } if (this.slowT > 0) { this.slowT -= dt; return dt * (this.slowT > .25 ? this.slowK : this.slowK + (1 - this.slowK) * (1 - this.slowT / .25)); } return dt; }
  apply(cam: THREE.Camera, dt: number, fp: number) {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * (1.0 + this.trauma * .5)); this.punch *= Math.exp(-9 * dt); const k = this.trauma ** 2 * settings.shake; if (k < .0004 && this.punch < .01) return; const m = 1 - fp * .55;
    this.o.set(this.n(1, 15), this.n(2, 17), this.n(3, 13)).multiplyScalar(k * .34 * m).addScaledVector(this.dir, this.punch * .28 * settings.shake * m); cam.position.add(this.o); this.E.set(this.n(4, 14) * k * .034 * m - this.punch * .012 * settings.shake, this.n(5, 12) * k * .03 * m, this.n(6, 11) * k * .055 * m); cam.quaternion.multiply(this.Q.setFromEuler(this.E));
  }
}
