import * as THREE from 'three/webgpu';
import { sm } from './motion';
/** Small companions never fly across the hero. Everything is measured in the picture: lat = how far beside the line from the camera to him, deep = how much farther away than he is. */
export class Aside {
  /** right in the picture, and away from the camera (both level) */ right = new THREE.Vector3(1, 0, 0); away = new THREE.Vector3(0, 0, -1); private far = 4; private cam = new THREE.Vector3(); private hero = new THREE.Vector3(); private side = -1; private wait = 0; private turn = -1;
  /** once for every picture: where the camera is and where he stands. Returns the side (-1 left … 1 right) on which a friend has room: away from the crosshair, or the other one when the screen ends there */
  look(dt: number, c: THREE.PerspectiveCamera, p: THREE.Vector3): number {
    this.cam.copy(c.position); this.hero.set(p.x, p.y + .95, p.z); this.away.set(p.x - c.position.x, 0, p.z - c.position.z); this.far = Math.max(.6, this.away.length()); if (this.away.lengthSq() > .01) this.away.normalize(); else this.away.set(0, 0, -1).applyQuaternion(c.quaternion).setY(0).normalize(); this.right.set(-this.away.z, 0, this.away.x);
    const e = c.matrixWorld.elements, off = (p.x - c.position.x) * e[0] + (p.z - c.position.z) * e[2], half = this.far * Math.tan(c.fov * Math.PI / 360) * c.aspect, out = Math.abs(off) < .12 ? this.side : Math.sign(off), want = half - Math.abs(off) < 1.3 ? -out : out;
    this.wait = want === this.side ? 0 : this.wait + dt; if (this.wait > .5) { this.side = want; this.wait = 0; } return this.turn += Math.max(-dt * 2.4, Math.min(dt * 2.4, this.side - this.turn));
  }
  /** a place beside him: s = -1 … 1 from left to right; on the way from one side to the other it leads around his far side */
  place(s: number, wide: number, deep: number, o: THREE.Vector3) { const a = s * Math.PI / 2; return o.addScaledVector(this.right, Math.sin(a) * wide).addScaledVector(this.away, deep + Math.cos(a) * Math.max(.6, wide * .8)); }
  /** pushes a thing out of his picture: `need` metres of free space beside the middle of his body */
  push(dt: number, x: THREE.Vector3, v: THREE.Vector3 | null, need: number) {
    const dx = x.x - this.hero.x, dz = x.z - this.hero.z, deep = dx * this.away.x + dz * this.away.z, lat = dx * this.right.x + dz * this.right.z, f = Math.max(.15, (this.far + deep) / this.far), dy = (x.y - (this.cam.y + (this.hero.y - this.cam.y) * f)) / f;
    const w = sm(.75, .38, deep) * sm(1.55, 1.15, Math.abs(dy)), free = need * f * w; if (Math.abs(lat) >= free) return; const s = Math.abs(lat) < .15 ? Math.sign(this.turn) || 1 : Math.sign(lat), k = (s * free - lat) * (1 - Math.exp(-15 * dt)); x.addScaledVector(this.right, k);
    if (v) { const u = v.x * this.right.x + v.z * this.right.z; if (u * s < 0) v.addScaledVector(this.right, -u * Math.min(1, 12 * dt)); }
  }
}
